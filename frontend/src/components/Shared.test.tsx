import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { StatTable, Pager, Status } from "./Shared";
afterEach(cleanup);
describe("statistical UI", () => {
  it("preserves missing values and labels units", () => {
    render(
      <MemoryRouter>
        <StatTable
          rows={[
            {
              id: "p1",
              name: "Sample",
              pts: null,
              ts_pct: 0.625,
              season: "2024-25",
            },
          ]}
          columns={["pts", "ts_pct"]}
        />
      </MemoryRouter>,
    );
    expect(screen.getByRole("cell", { name: /^—$/ })).toBeInTheDocument();
    expect(screen.getByText("62.5%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Sample/ })).toHaveAttribute(
      "href",
      "/players/p1?season=2024-25",
    );
  });
  it("exposes sorting and bounds pagination", () => {
    const sort = vi.fn(),
      page = vi.fn();
    render(
      <MemoryRouter>
        <StatTable
          rows={[{ id: "p", name: "P" }]}
          columns={["pts"]}
          onSort={sort}
        />
        <Pager page={1} total={26} size={25} onChange={page} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: "PTS" }));
    expect(sort).toHaveBeenCalledWith("pts");
    expect(
      screen.getByRole("button", { name: "Previous page" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(page).toHaveBeenCalledWith(2);
  });
  it("makes API errors recoverable", () => {
    const retry = vi.fn();
    render(
      <Status
        query={{
          isPending: false,
          error: new Error("Connection failed"),
          refetch: retry,
        }}
      >
        Ready
      </Status>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Connection failed");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
