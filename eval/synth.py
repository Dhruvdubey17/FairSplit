"""Synthetic restaurant receipts, photographed on a table, with exact labels.

    python -m eval.synth        writes eval/data/synth/ (photos and labels, fixed seed)
    python -m eval.run --dataset synth --ocr doctr

CORD is Indonesian and SROIE Malaysian. A group dinner app also meets US sales tax, VAT
already inside the prices, Indian CGST and SGST, service charges, discounts, printed tips
and yen. Each receipt's amounts are computed first and then printed, so the label is right
by construction. The photos use the system's monospace fonts, so they differ a little
between machines; the labels do not.
"""

import json
import random
from collections.abc import Callable, Iterator
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

import cv2
import numpy as np

from fairsplit.money import exponent_for
from fairsplit.schema import Item, Receipt

DIR = Path(__file__).parent / "data" / "synth"
SEED = 2027
PER_STYLE = 5
FONTS = [
    "/System/Library/Fonts/Menlo.ttc",
    "/System/Library/Fonts/Supplemental/Courier New.ttf",
    "/System/Library/Fonts/Supplemental/Andale Mono.ttf",
    "/System/Library/Fonts/Supplemental/PTMono.ttc",
    "/System/Library/Fonts/Courier.ttc",
]


@dataclass
class Style:
    key: str
    currency: str
    merchants: list[str]
    address: list[str]
    menu: list[tuple[str, str]]  # name, price in major units as printed
    words: dict[str, str]  # subtotal, total, tax labels and so on
    taxes_on_top: list[tuple[str, str]] = field(default_factory=list)  # label, rate
    tax_included: tuple[str, str] | None = None  # label, rate
    service: tuple[str, str] | None = None  # label, rate; taxed when taxes are on top
    thousands: str = ","
    decimal: str = "."
    symbol: str = ""  # printed before amounts on the total lines
    quantity: str = "prefix"  # prefix "2 Tacos", below "  2 x 4.50", at "2 @ 4.50"
    notes: list[str] = field(default_factory=list)  # zero-priced lines under a dish
    discounts: list[str] = field(default_factory=list)
    printed_tip: bool = False  # card slips with the tip already written in
    suggested_tip: bool = False  # "18% = 12.40" lines that are not part of the total
    footer: list[str] = field(default_factory=list)


STYLES = [
    Style(
        "us",
        "USD",
        ["THE COPPER SKILLET", "LUCKY 7 TAQUERIA", "HARBOR LIGHT DINER", "ROSIE'S PIZZERIA"],
        ["412 W Main St", "Austin, TX 78701", "(512) 555-0143"],
        [
            ("Chicken Tacos", "13.50"),
            ("Carne Asada Burrito", "15.75"),
            ("Chips & Salsa", "5.25"),
            ("Classic Cheeseburger", "14.99"),
            ("Sweet Potato Fries", "6.50"),
            ("Caesar Salad", "11.00"),
            ("Margherita Pizza", "18.00"),
            ("Wings 10pc", "16.49"),
            ("Iced Tea", "3.25"),
            ("Draft IPA", "7.00"),
            ("Margarita", "11.50"),
            ("Fountain Soda", "2.99"),
            ("Fish & Chips", "19.25"),
            ("Mac & Cheese", "9.75"),
            ("Brownie Sundae", "8.50"),
            ("Club Sandwich", "13.25"),
        ],
        {"subtotal": "Subtotal", "total": "TOTAL", "tip": "Tip"},
        taxes_on_top=[("Sales Tax 8.25%", "0.0825")],
        symbol="$",
        notes=["  no onions", "  sub side salad", "  medium rare", "  extra lime", "  ** rush **"],
        discounts=["Happy Hour", "Coupon 10OFF"],
        printed_tip=True,
        suggested_tip=True,
        footer=["VISA ************4417", "AUTH CODE 083312", "THANK YOU - COME AGAIN!"],
    ),
    Style(
        "uk",
        "GBP",
        ["THE RED LION", "DISHOOM KINGS CROSS", "THE ANCHOR & HOPE"],
        ["5 Stable St, London N1C 4AB", "VAT No. 284 5521 07"],
        [
            ("Fish and Chips", "17.50"),
            ("Sunday Roast Beef", "21.00"),
            ("Scotch Egg", "7.50"),
            ("Pint of Pale Ale", "6.20"),
            ("Pint of Stout", "6.40"),
            ("Glass House Red", "8.75"),
            ("Chicken Tikka Masala", "15.90"),
            ("Garlic Naan", "4.20"),
            ("Sticky Toffee Pudding", "8.00"),
            ("Chunky Chips", "4.50"),
            ("Lemonade", "3.60"),
            ("Ploughman's Lunch", "13.50"),
        ],
        {"subtotal": "Subtotal", "total": "TOTAL TO PAY", "tax": "VAT"},
        tax_included=("VAT @ 20% included", "0.20"),
        service=("Discretionary Service 12.5%", "0.125"),
        symbol="£",
        quantity="at",
        notes=["  no peas", "  gravy on side"],
        footer=["Thank you for dining with us", "Service charge is optional"],
    ),
    Style(
        "de",
        "EUR",
        ["GASTHAUS ZUR LINDE", "TRATTORIA DA MARCO", "BRAUHAUS AM MARKT"],
        ["Marktplatz 7", "80331 Muenchen", "St.-Nr. 143/227/50031"],
        [
            ("Wiener Schnitzel", "18,90"),
            ("Schweinebraten", "16,50"),
            ("Bratkartoffeln", "4,90"),
            ("Helles 0,5l", "4,80"),
            ("Weissbier 0,5l", "5,20"),
            ("Apfelschorle 0,4l", "3,90"),
            ("Kaesespaetzle", "13,90"),
            ("Pizza Margherita", "11,50"),
            ("Tiramisu", "6,80"),
            ("Brezel", "2,50"),
            ("Obatzda", "7,90"),
            ("Espresso", "2,60"),
        ],
        {"subtotal": "Zwischensumme", "total": "SUMME EUR"},
        tax_included=("enth. MwSt 19%", "0.19"),
        thousands=".",
        decimal=",",
        quantity="below",
        footer=["Vielen Dank fuer Ihren Besuch!", "Tisch 12  Bed. 3  Beleg 4471"],
    ),
    Style(
        "in",
        "INR",
        ["SPICE ROUTE KITCHEN", "SAGAR RATNA", "BOMBAY BRASSERIE"],
        ["12 MG Road, Bengaluru 560001", "GSTIN 29ABCDE1234F1Z5"],
        [
            ("Paneer Butter Masala", "320.00"),
            ("Dal Makhani", "280.00"),
            ("Butter Naan", "60.00"),
            ("Chicken Biryani", "380.00"),
            ("Masala Dosa", "140.00"),
            ("Veg Thali", "260.00"),
            ("Gulab Jamun", "90.00"),
            ("Sweet Lassi", "110.00"),
            ("Masala Chai", "45.00"),
            ("Jeera Rice", "180.00"),
            ("Tandoori Roti", "35.00"),
            ("Fresh Lime Soda", "95.00"),
        ],
        {"subtotal": "Sub Total", "total": "Grand Total"},
        taxes_on_top=[("CGST @ 2.5%", "0.025"), ("SGST @ 2.5%", "0.025")],
        quantity="at",
        footer=["Thank You! Visit Again", "Bill No. 20451  Table 8"],
    ),
    Style(
        "sg",
        "SGD",
        ["JUMBO SEAFOOD", "SONG FA BAK KUT TEH", "TIAN TIAN CHICKEN RICE"],
        ["20 Upper Circular Rd #01-01", "Singapore 058416", "GST Reg No. M2-0099887-6"],
        [
            ("Chilli Crab (Med)", "88.00"),
            ("Cereal Prawns", "32.00"),
            ("Fried Mantou 6pc", "7.20"),
            ("Kang Kong Belacan", "16.00"),
            ("Chicken Rice", "6.50"),
            ("Bak Kut Teh", "9.80"),
            ("Tiger Beer", "12.00"),
            ("Lime Juice", "4.50"),
            ("Yang Chow Fried Rice", "18.00"),
            ("Chinese Tea", "2.00"),
            ("Wet Towel", "0.50"),
        ],
        {"subtotal": "SUBTOTAL", "total": "TOTAL"},
        taxes_on_top=[("GST 9%", "0.09")],
        service=("SVC CHG 10%", "0.10"),
        symbol="$",
        quantity="at",
        footer=["PAX: 4   TABLE: A12", "THANK YOU, PLEASE COME AGAIN"],
    ),
    Style(
        "jp",
        "JPY",
        ["IZAKAYA TORIKICHI", "RAMEN ICHIBANYA", "SUSHI KAZU"],
        ["1-2-3 Dogenzaka, Shibuya-ku", "Tokyo 150-0043", "TEL 03-5555-0199"],
        [
            ("Yakitori Moriawase", "1280"),
            ("Karaage", "680"),
            ("Edamame", "380"),
            ("Draft Beer (M)", "590"),
            ("Highball", "480"),
            ("Tonkotsu Ramen", "980"),
            ("Gyoza 6pc", "450"),
            ("Salmon Nigiri", "520"),
            ("Miso Soup", "250"),
            ("Oolong Tea", "350"),
            ("Agedashi Tofu", "540"),
        ],
        {"subtotal": "Subtotal", "total": "TOTAL"},
        tax_included=("(Incl. Consumption Tax 10%)", "0.10"),
        symbol="¥",
        footer=["Arigatou gozaimashita", "Receipt No. 0042-118"],
    ),
    Style(
        "ca",
        "CAD",
        ["MAPLE & OAK BISTRO", "LA BANQUISE", "THE KEG STEAKHOUSE"],
        ["1130 Robson St, Vancouver BC", "GST# 81234 5678 RT0001"],
        [
            ("Poutine Classique", "13.95"),
            ("Smoked Meat Sandwich", "18.50"),
            ("Caesar Cocktail", "11.00"),
            ("Butter Tart", "6.25"),
            ("Sirloin 8oz", "38.00"),
            ("House Salad", "9.50"),
            ("Local Lager", "8.25"),
            ("Salmon Burger", "21.00"),
            ("Onion Rings", "7.75"),
            ("Coffee", "3.50"),
        ],
        {"subtotal": "Subtotal", "total": "Total", "tip": "Tip"},
        taxes_on_top=[("GST 5%", "0.05"), ("PST 7%", "0.07")],
        symbol="$",
        printed_tip=True,
        discounts=["Loyalty Reward"],
        footer=["MASTERCARD ****8821", "Merci / Thank you"],
    ),
    Style(
        "mx",
        "MXN",
        ["TAQUERIA EL FARO", "CANTINA LA VICTORIA"],
        ["Av. Reforma 222, Col. Juarez", "CDMX 06600", "RFC FAR150312AB1"],
        [
            ("Tacos al Pastor (3)", "85.00"),
            ("Quesadilla", "70.00"),
            ("Guacamole", "120.00"),
            ("Agua de Jamaica", "45.00"),
            ("Cerveza Victoria", "55.00"),
            ("Pozole Rojo", "150.00"),
            ("Enchiladas Verdes", "135.00"),
            ("Churros", "65.00"),
            ("Michelada", "90.00"),
        ],
        {"subtotal": "Subtotal", "total": "TOTAL"},
        tax_included=("IVA 16% incluido", "0.16"),
        symbol="$",
        footer=["Gracias por su visita", "Propina no incluida"],
    ),
]


def _round(value: Decimal) -> int:
    return int(value.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _minor(printed: str, exponent: int, decimal: str) -> int:
    return _round(
        Decimal(printed.replace(",", ".") if decimal == "," else printed).scaleb(exponent)
    )


def _fmt(minor: int, exponent: int, style: Style, symbol: bool = False) -> str:
    text = f"{Decimal(minor).scaleb(-exponent):,.{exponent}f}"
    text = text.replace(",", "\0").replace(".", style.decimal).replace("\0", style.thousands)
    return f"{style.symbol}{text}" if symbol and style.symbol else text


def compose(style: Style, rng: random.Random, width: int) -> tuple[list[tuple[str, str]], Receipt]:
    """Print one receipt as (kind, text) lines and return its label. No I/O."""
    e = exponent_for(style.currency)

    def row(left: str, right: str) -> str:
        room = width - len(right) - 1
        left = left if len(left) <= room else left[: room - 1].rstrip() + "."
        return left + " " * (width - len(left) - len(right)) + right

    def money(minor: int, symbol: bool = False) -> str:
        return _fmt(minor, e, style, symbol)

    lines: list[tuple[str, str]] = [("title", rng.choice(style.merchants))]
    lines += [("center", a) for a in style.address]
    when = datetime(2026, 1, 1) + timedelta(minutes=rng.randrange(0, 365 * 24 * 60))
    lines += [
        ("blank", ""),
        ("text", row(when.strftime("%d/%m/%Y %H:%M"), f"Chk {rng.randrange(1000, 9999)}")),
    ]
    lines += [
        (
            "text",
            row(
                f"Server: {rng.choice(['Maria', 'Ken', 'Priya', 'Tom', 'Aiko', 'Luis'])}",
                f"Guests: {rng.randrange(2, 7)}",
            ),
        )
    ]
    lines.append(("text", "-" * width))

    items: list[Item] = []
    for name, price in rng.sample(style.menu, rng.randrange(3, min(9, len(style.menu)) + 1)):
        quantity = rng.choices([1, 2, 3, 4], weights=[70, 20, 7, 3])[0]
        unit = _minor(price, e, style.decimal)
        total = unit * quantity
        # Long names are cut to fit the paper, and the label keeps what was printed.
        extra = {"prefix": 2, "at": 4 + len(money(unit)), "below": 0}[style.quantity]
        room = width - len(money(total)) - 1 - (extra if quantity > 1 else 0)
        if len(name) > room:
            name = name[: room - 1].rstrip() + "."
        items.append(Item(name=name, quantity=quantity, unit_price=unit, total_price=total))
        if quantity == 1:
            lines.append(("text", row(name, money(total))))
        elif style.quantity == "prefix":
            lines.append(("text", row(f"{quantity} {name}", money(total))))
        elif style.quantity == "at":
            lines.append(("text", row(f"{quantity} {name} @{money(unit)}", money(total))))
        else:
            lines += [("text", name), ("text", row(f"  {quantity} x {money(unit)}", money(total)))]
        if style.notes and rng.random() < 0.2:
            lines.append(("text", rng.choice(style.notes)))
    lines.append(("text", "-" * width))

    items_sum = sum(i.total_price for i in items)
    discount = 0
    if style.discounts and rng.random() < 0.35:
        discount = _round(Decimal(items_sum) * Decimal(rng.choice(["0.10", "0.15", "0.05"])))
        lines.append(("text", row(rng.choice(style.discounts), f"-{money(discount)}")))
    subtotal = items_sum - discount
    lines.append(("text", row(style.words["subtotal"], money(subtotal))))

    service = 0
    if style.service and rng.random() < 0.7:
        service = _round(Decimal(subtotal) * Decimal(style.service[1]))
        lines.append(("text", row(style.service[0], money(service))))
    tax = 0
    for label, rate in style.taxes_on_top:
        amount = _round(Decimal(subtotal + service) * Decimal(rate))
        tax += amount
        lines.append(("text", row(label, money(amount))))
    tip = 0
    if style.printed_tip and rng.random() < 0.4:
        tip = _round(Decimal(subtotal) * Decimal(rng.choice(["0.15", "0.18", "0.20"])))
        lines.append(("text", row(style.words["tip"], money(tip))))
    total = subtotal + service + tax + tip
    lines.append(("bold", row(style.words["total"], money(total, symbol=True))))
    if style.tax_included:
        label, rate = style.tax_included
        inside = total - _round(Decimal(total) / (1 + Decimal(rate)))
        lines.append(("text", row(label, money(inside))))
    if style.suggested_tip and not tip and rng.random() < 0.6:
        lines += [("blank", ""), ("center", "Suggested gratuity:")]
        for pct in ("18", "20", "22"):
            amount = money(_round(Decimal(subtotal) * Decimal(pct) / 100))
            lines.append(("center", f"{pct}% = {amount}"))
    lines += [("blank", "")] + [("center", f) for f in style.footer]

    label = Receipt(
        merchant=lines[0][1],
        currency=style.currency,
        currency_exponent=e,
        items=items,
        subtotal=subtotal,
        tax=tax,  # 0 when the prices already include it: nobody pays it on top
        service_charge=service,
        tip=tip,
        discount=discount,
        total=total,
    )
    return lines, label


def render(lines: list[tuple[str, str]], width: int, rng: random.Random) -> np.ndarray:
    """A thermal print: grey ink on off-white paper, faded in places."""
    from PIL import Image, ImageDraw, ImageFont  # only for making photos, not for the tests

    fonts = [f for f in FONTS if Path(f).exists()]
    if not fonts:
        raise SystemExit("No monospace system font found; eval.synth needs macOS fonts")
    path = rng.choice(fonts)
    size = rng.randrange(24, 31)
    font = ImageFont.truetype(path, size)
    big = ImageFont.truetype(path, round(size * 1.4))
    char = font.getbbox("M")[2]
    step = round(size * rng.uniform(1.2, 1.4))
    margin = char * 2
    paper_w = char * width + margin * 2
    height = margin * 2 + step * (len(lines) + 2)
    paper = Image.new("L", (paper_w, height), rng.randrange(236, 252))
    draw = ImageDraw.Draw(paper)
    y = margin
    for kind, text in lines:
        ink = rng.randrange(15, 75)
        face = big if kind == "title" else font
        w = draw.textlength(text, font=face)
        x = (paper_w - w) / 2 if kind in ("title", "center") else margin
        draw.text((x, y), text, fill=ink, font=face)
        if kind == "bold":
            draw.text((x + 1, y), text, fill=ink, font=face)
        y += round(step * 1.5) if kind == "title" else step
    image = np.array(paper, np.float32)
    # Thermal heads fade in bands along the paper.
    fade = 1 + rng.uniform(0, 0.5) * np.sin(np.linspace(0, rng.uniform(2, 8), height))[:, None]
    image = 255 - (255 - image) / np.clip(fade, 1, None)
    return np.clip(image, 0, 255).astype(np.uint8)


def photograph(paper: np.ndarray, rng: random.Random, hard: bool) -> bytes:
    """Lay the receipt on a table and take a phone photo of it: tilt, curl, light, blur."""
    h, w = paper.shape
    nprng = np.random.default_rng(rng.randrange(2**32))
    # Paper curl: a slow sideways wave.
    amp = rng.uniform(1, 7 if hard else 4)
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    xs += amp * np.sin(ys / rng.uniform(150, 400))
    ys += amp * 0.5 * np.sin(xs / rng.uniform(200, 500))
    paper = cv2.remap(paper, xs, ys, cv2.INTER_LINEAR, borderValue=255)
    warm = np.dstack([paper * 0.96, paper * 0.99, paper]).astype(np.uint8)  # BGR, slightly warm

    canvas_h, canvas_w = round(h * 1.2), round(max(w * 1.6, h * 0.75))
    table = rng.choice([(38, 60, 92), (30, 30, 34), (210, 214, 218), (70, 100, 130), (20, 45, 75)])
    background = np.empty((canvas_h, canvas_w, 3), np.float32)
    background[:] = table
    background += nprng.normal(0, 10, (canvas_h, canvas_w, 1))
    background = cv2.GaussianBlur(background, (0, 0), 3)

    tilt = 0.08 if hard else 0.04
    x0, y0 = (canvas_w - w) / 2, (canvas_h - h) / 2
    src = np.float32([[0, 0], [w, 0], [w, h], [0, h]])
    dst = np.float32(
        [
            [cx + rng.uniform(-tilt, tilt) * w, cy + rng.uniform(-tilt, tilt) * h * 0.3]
            for cx, cy in [(x0, y0), (x0 + w, y0), (x0 + w, y0 + h), (x0, y0 + h)]
        ]
    )
    matrix = cv2.getPerspectiveTransform(src, dst)
    size = (canvas_w, canvas_h)
    placed = cv2.warpPerspective(warm, matrix, size).astype(np.float32)
    mask = cv2.warpPerspective(np.ones((h, w), np.float32), matrix, size)[..., None]
    photo = placed * mask + background * (1 - mask)

    # Uneven light: a soft gradient, sometimes a hand or phone shadow across one side.
    gy, gx = np.mgrid[0:canvas_h, 0:canvas_w].astype(np.float32)
    angle = rng.uniform(0, np.pi * 2)
    ramp = np.cos(angle) * gx / canvas_w + np.sin(angle) * gy / canvas_h
    light = 1 - rng.uniform(0.05, 0.3 if hard else 0.18) * (ramp - ramp.min()) / np.ptp(ramp)
    if rng.random() < (0.5 if hard else 0.25):
        edge = rng.uniform(0.2, 0.5) * canvas_w
        light *= np.where(gx < edge, rng.uniform(0.55, 0.8), 1.0)
        light = cv2.GaussianBlur(light, (0, 0), 25)
    photo *= light[..., None]

    blur = rng.uniform(0.3, 1.8 if hard else 1.0)
    photo = cv2.GaussianBlur(photo, (0, 0), blur)
    photo += nprng.normal(0, rng.uniform(2, 7), photo.shape)
    photo = np.clip(photo, 0, 255).astype(np.uint8)
    long_edge = rng.randrange(2000, 3200)
    scale = long_edge / max(photo.shape[:2])
    photo = cv2.resize(photo, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    ok, jpeg = cv2.imencode(".jpg", photo, [cv2.IMWRITE_JPEG_QUALITY, rng.randrange(78, 93)])
    if not ok:
        raise ValueError("Could not encode the photo")
    return jpeg.tobytes()


def samples(seed: int = SEED) -> Iterator[tuple[str, Callable[[], bytes], Receipt]]:
    """Every synthetic receipt as (id, photo maker, label). Labels need no rendering."""
    rng = random.Random(seed)
    for style in STYLES:
        for n in range(1, PER_STYLE + 1):
            width = rng.randrange(36, 45)
            lines, label = compose(style, rng, width)
            photo_rng = random.Random(rng.randrange(2**32))
            hard = n == PER_STYLE  # one harder photo per style

            def photo(
                lines: list[tuple[str, str]] = lines,
                r: random.Random = photo_rng,
                w: int = width,
                h: bool = hard,
            ) -> bytes:
                return photograph(render(lines, w, r), r, h)

            yield f"synth-{style.key}-{n}", photo, label


def generate() -> None:
    (DIR / "images").mkdir(parents=True, exist_ok=True)
    (DIR / "labels").mkdir(parents=True, exist_ok=True)
    for sample_id, photo, label in samples():
        (DIR / "images" / f"{sample_id}.jpg").write_bytes(photo())
        (DIR / "labels" / f"{sample_id}.json").write_text(label.model_dump_json(indent=2))
        print(f"\r{sample_id}", end="", flush=True)
    print()


def load() -> Iterator[tuple[str, bytes, Receipt]]:
    if not (DIR / "labels").exists():
        generate()
    for label in sorted((DIR / "labels").glob("*.json")):
        yield (
            label.stem,
            (DIR / "images" / f"{label.stem}.jpg").read_bytes(),
            Receipt.model_validate(json.loads(label.read_text())),
        )


if __name__ == "__main__":
    generate()
