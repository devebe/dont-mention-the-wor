import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { SidePanel, type SidePanelProps } from "../src/components/SidePanel";
import type { Conversation } from "../src/lib/types";
import { renderWithTheme } from "./render";

const roosters: Conversation = {
  id: "c1", title: "Mag de OR meebeslissen over nieuwe werkroosters en pauzetijden?",
  turns: [{ id: "t1", question: "q", at: "2026-12-12T10:00:00Z", response: { status: 200, grounded: true } }],
};

function panel(props: Partial<SidePanelProps> = {}) {
  const all: SidePanelProps = {
    conversations: [roosters], currentId: "c1",
    onSelect: vi.fn(), onNew: vi.fn(), onRename: vi.fn(), onDelete: vi.fn(), ...props,
  };
  renderWithTheme(<SidePanel {...all} />);
  return all;
}

const expand = () => fireEvent.click(screen.getByRole("button", { name: "Menu uitklappen" }));
const openMenu = () => fireEvent.click(screen.getByRole("button", { name: `Opties voor "${roosters.title}"` }));

describe("SidePanel", () => {
  it("starts collapsed with two named icon buttons and tooltips", async () => {
    const { onNew } = panel();
    expect(screen.queryByRole("navigation", { name: "Gesprekken" })).toBeNull();
    fireEvent.mouseEnter(screen.getByRole("button", { name: "Menu uitklappen" }));
    expect(await screen.findByRole("tooltip")).toHaveProperty("textContent", "Menu uitklappen");
    fireEvent.click(screen.getByRole("button", { name: "Nieuw gesprek" }));
    expect(onNew).toHaveBeenCalledOnce();
  });

  it("keeps ☰ in place and turns the pencil into a \"Nieuw gesprek\" button when expanding", () => {
    panel();
    const menu = screen.getByRole("button", { name: "Menu uitklappen" });
    const write = screen.getByRole("button", { name: "Nieuw gesprek" });
    expand();
    expect(screen.getByRole("button", { name: "Menu inklappen" })).toBe(menu); // same element, not re-created
    expect(screen.getByRole("button", { name: "Nieuw gesprek" })).toBe(write);
    expect(write.textContent).toContain("Nieuw gesprek");
  });

  it("expands to the list and footer, collapses again, and remembers it", () => {
    panel({ footer: <p>Nog 17 van 20 vragen vandaag.</p> });
    expand();
    expect(screen.getByRole("button", { name: roosters.title })).toBeTruthy();
    expect(screen.getByText("Nog 17 van 20 vragen vandaag.")).toBeTruthy();
    expect(localStorage.getItem("wor-chat:side-panel")).toBe("open");
    fireEvent.click(screen.getByRole("button", { name: "Menu inklappen" }));
    expect(screen.queryByRole("navigation", { name: "Gesprekken" })).toBeNull();
    expect(localStorage.getItem("wor-chat:side-panel")).toBe("closed");
  });

  it("shows a warning dot on ☰ while collapsed, with the warning in its name", () => {
    panel({ alert: "Nog 2 vragen vandaag." });
    expect(screen.getByTestId("warning-dot")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Menu uitklappen. Nog 2 vragen vandaag." }));
    expect(screen.queryByTestId("warning-dot")).toBeNull(); // the meter itself is now in view
  });

  it("reports when it takes room beside the page (open, wide screen) and when it floats", () => {
    const onDockedChange = vi.fn();
    panel({ onDockedChange });
    expect(onDockedChange).toHaveBeenLastCalledWith(false);
    expand();
    expect(onDockedChange).toHaveBeenLastCalledWith(true);
  });

  it("is fixed to the window's top left corner on a wide screen, so it never scrolls away", () => {
    panel();
    const style = getComputedStyle(screen.getByRole("complementary", { name: "Zijpaneel" }));
    expect([style.position, style.top, style.left]).toEqual(["fixed", "8px", "8px"]);
    expand();
    expect(getComputedStyle(screen.getByRole("complementary", { name: "Zijpaneel" })).position).toBe("fixed");
  });

  it("shows no dot without an alert", () => {
    panel();
    expect(screen.queryByTestId("warning-dot")).toBeNull();
  });

  it("draws each conversation as a 40px row with a 32px \"⋯\" button", () => {
    panel();
    expand();
    const row = screen.getByRole("button", { name: roosters.title }).closest("li")!;
    expect(getComputedStyle(row).height).toBe("40px");
    const more = screen.getByRole("button", { name: `Opties voor "${roosters.title}"` });
    expect([getComputedStyle(more).width, getComputedStyle(more).height]).toEqual(["32px", "32px"]);
    // concentric corners: the row has 8px, the button sits 4px inside it, so 4px
    expect([getComputedStyle(row).borderTopLeftRadius, getComputedStyle(more).borderTopLeftRadius]).toEqual(["8px", "4px"]);
  });

  it("renames a conversation from its ⋯ menu", async () => {
    const { onRename } = panel();
    expand();
    openMenu();
    fireEvent.click(await screen.findByText("Naam wijzigen"));
    const field = screen.getByRole("textbox", { name: "Nieuwe naam voor het gesprek" });
    fireEvent.change(field, { target: { value: "  Roosters  " } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onRename).toHaveBeenCalledWith("c1", "Roosters");
  });

  it("does not rename on Escape", async () => {
    const { onRename } = panel();
    expand();
    openMenu();
    fireEvent.click(await screen.findByText("Naam wijzigen"));
    const field = screen.getByRole("textbox", { name: "Nieuwe naam voor het gesprek" });
    fireEvent.change(field, { target: { value: "Iets anders" } });
    fireEvent.keyDown(field, { key: "Escape" });
    expect(onRename).not.toHaveBeenCalled();
  });

  it("deletes only after confirming it by name", async () => {
    const { onDelete } = panel();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    expand();
    openMenu();
    fireEvent.click(await screen.findByText("Verwijderen"));
    expect(onDelete).not.toHaveBeenCalled();
    openMenu();
    fireEvent.click(await screen.findByText("Verwijderen"));
    expect(confirm.mock.calls[1][0]).toContain("Mag de OR meebeslissen");
    expect(onDelete).toHaveBeenCalledWith("c1");
  });

  it("shows no tooltips on a phone", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query.includes("max-width"), media: query, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    }) as unknown as MediaQueryList);
    panel();
    const menu = screen.getByRole("button", { name: "Menu uitklappen" });
    fireEvent.mouseEnter(menu);
    fireEvent.focus(menu);
    await new Promise((r) => setTimeout(r, 400));
    expect(screen.queryByRole("tooltip")).toBeNull();
    vi.restoreAllMocks();
  });

  it("on a phone, opens over the page and closes once a conversation is chosen", async () => {
    vi.spyOn(window, "matchMedia").mockImplementation((query: string) => ({
      matches: query.includes("max-width"), media: query, onchange: null,
      addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
    }) as unknown as MediaQueryList);
    const { onSelect } = panel();
    const card = getComputedStyle(screen.getByRole("complementary", { name: "Zijpaneel" }));
    expect([card.right, card.left]).toEqual(["8px", "auto"]); // top right on a phone, clear of where lines start
    expand();
    const dialog = await screen.findByRole("dialog");
    // ☰ turns into × for closing the full-screen panel
    const close = await within(dialog).findByRole("button", { name: "Menu sluiten" });
    await waitFor(() => expect(close.querySelector("line")?.getAttribute("class")).toBeTruthy());
    await waitFor(() => expect(getComputedStyle(close.querySelector("line")!).transform).toContain("rotate(45deg)"));
    fireEvent.click(within(dialog).getByRole("button", { name: roosters.title }));
    expect(onSelect).toHaveBeenCalledWith("c1");
    expect(localStorage.getItem("wor-chat:side-panel")).toBeNull(); // not remembered on a phone
    vi.restoreAllMocks();
  });
});
