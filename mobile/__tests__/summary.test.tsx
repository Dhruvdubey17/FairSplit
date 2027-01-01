import { fireEvent, render, screen } from "@testing-library/react-native";
import { Share, StyleSheet } from "react-native";
import Summary from "../app/summary";
import { withDraft } from "../test/fixtures";

jest.mock("expo-router", () => ({ router: { dismissAll: jest.fn() } }));
jest.mock("expo-clipboard", () => ({ setStringAsync: jest.fn(async () => true) }));

const assigned = { i1: { a: 1 }, i2: { a: 1, b: 1 }, i3: { b: 1 } };

describe("Summary", () => {
  it("gives each person a share that adds up to the receipt, tax included", async () => {
    await render(<Summary />, { wrapper: withDraft({ id: "s1", assignments: assigned }) });
    // Alex: 13,000 + 12,000 = 25,000 of 46,000 items, so 2,500 of the 4,600 tax.
    expect(screen.getByLabelText(/^Alex Kim owes 27,500\. Items 25,000, Tax 2,500$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Bo owes 23,100\. Items 21,000, Tax 2,100$/)).toBeTruthy();
    expect(screen.getByLabelText("Total 50,600 IDR")).toBeTruthy();
  });

  it("shows an added tip as a tip, not as a difference from the receipt", async () => {
    await render(<Summary />, {
      wrapper: withDraft({ id: "s3", assignments: assigned, tip: { kind: "percent", percent: 10 } }),
    });
    // 10% of the 46,000 in items is 4,600 on top of the printed 50,600.
    expect(screen.getByLabelText("Total 55,200 IDR")).toBeTruthy();
    expect(screen.getByText("Receipt 50,600 + tip 4,600")).toBeTruthy();
    expect(screen.queryByText(/The receipt printed/)).toBeNull();
  });

  it("gives every person the same columns, so they line up down the page", async () => {
    // Alex had everything, so Bo pays no tax; Bo still gets a Tax column of 0.
    const all = { i1: { a: 1 }, i2: { a: 1 }, i3: { a: 1 } };
    await render(<Summary />, { wrapper: withDraft({ id: "s4", assignments: all }) });
    expect(screen.getByLabelText(/^Bo owes 0\. Items 0, Tax 0$/)).toBeTruthy();
  });

  it("sizes every figure together, so one long amount does not shrink on its own", async () => {
    await render(<Summary />, { wrapper: withDraft({ id: "s5", assignments: assigned }) });
    const sizes = ["25,000", "2,500", "21,000", "2,100"].map(
      (figure) => StyleSheet.flatten(screen.getByText(figure).props.style).fontSize,
    );
    expect(new Set(sizes).size).toBe(1);
  });

  it("shares a plain-text summary", async () => {
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: "sharedAction", activityType: undefined });
    await render(<Summary />, { wrapper: withDraft({ id: "s2", assignments: assigned }) });
    await fireEvent.press(screen.getByRole("button", { name: "Share with the group" }));
    expect(share).toHaveBeenCalledWith({
      message: "Tous les Jours\nAlex Kim: 27,500\nBo: 23,100\nTotal: 50,600",
    });
  });
});
