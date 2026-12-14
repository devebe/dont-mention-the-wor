import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { ProfileMenu } from "../src/components/ProfileMenu";
import { ThemeChoice } from "../src/components/SettingsDialog";
import { renderWithTheme } from "./render";

describe("ProfileMenu", () => {
  it("opens Instellingen from the profile menu and changes the theme there", async () => {
    const onThemeChange = vi.fn();
    renderWithTheme(<ProfileMenu themePreference="system" onThemeChange={onThemeChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Profiel: Gast" }));
    fireEvent.click(await screen.findByText("Instellingen"));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Systeem" })).toHaveProperty("checked", true);
    fireEvent.click(screen.getByRole("radio", { name: "Donker" }));
    expect(onThemeChange).toHaveBeenCalledWith("dark");
  });
});

describe("ThemeChoice", () => {
  it("is a radio group named Thema with light, dark and system", () => {
    renderWithTheme(<ThemeChoice value="light" onChange={() => {}} />);
    expect(screen.getByRole("group", { name: "Thema" })).toBeTruthy();
    expect(screen.getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual(["light", "dark", "system"]);
    expect(screen.getByRole("radio", { name: "Licht" })).toHaveProperty("checked", true);
  });
});
