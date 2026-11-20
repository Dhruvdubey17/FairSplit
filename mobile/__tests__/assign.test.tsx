import { fireEvent, render, screen } from "@testing-library/react-native";
import Assign from "../app/assign";
import { withDraft } from "../test/fixtures";

jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));

describe("Assign", () => {
  it("drops the selected person's chip on a dish and updates their running total", async () => {
    await render(<Assign />, { wrapper: withDraft({}) });
    await fireEvent.press(screen.getByLabelText(/^Bo, 0 so far/));
    await fireEvent.press(screen.getByLabelText(/^Egg tart, 13,000, nobody yet/));
    expect(screen.getByLabelText(/^Egg tart, 13,000, Bo$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Bo, 13,000 so far/)).toBeTruthy();
  });

  it("blocks the tip until every dish has someone, then splits the rest evenly", async () => {
    await render(<Assign />, { wrapper: withDraft({ assignments: { i1: { a: 1 } } }) });
    const next = screen.getByRole("button", { name: "Add the tip" });
    expect(next).toBeDisabled();
    await fireEvent.press(screen.getByRole("button", { name: "Split the other 2 among everyone" }));
    expect(next).toBeEnabled();
    expect(screen.getByLabelText(/^Redbean bread, 9,000, everyone/)).toBeTruthy();
  });
});
