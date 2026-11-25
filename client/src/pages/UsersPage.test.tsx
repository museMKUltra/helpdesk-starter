import { afterEach, describe, expect, mock, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { api } from "@/lib/api";
import UsersPage from "./UsersPage";

const users = [
  {
    id: "u1",
    name: "Ada Admin",
    email: "ada@example.com",
    role: "admin",
    createdAt: "2026-01-15T10:00:00.000Z",
  },
  {
    id: "u2",
    name: "Alan Agent",
    email: "alan@example.com",
    role: "agent",
    createdAt: "2026-03-02T08:30:00.000Z",
  },
];

function ok<T>(data: T) {
  return Promise.resolve({ data, status: 200 } as AxiosResponse<T>);
}

function mockGet(impl: () => Promise<unknown>) {
  return spyOn(api, "get").mockImplementation(impl as typeof api.get);
}

// A fresh client per test so cached data never leaks between tests; no retries so the
// error state shows immediately.
function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <UsersPage />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  mock.restore();
});

describe("UsersPage", () => {
  test("requests the admin users endpoint with an abort signal", async () => {
    const get = mockGet(() => ok({ users }));
    renderPage();

    await screen.findByRole("table");
    expect(get).toHaveBeenCalledTimes(1);
    const [url, config] = get.mock.calls[0]!;
    expect(url).toBe("/admin/users");
    expect(config?.signal).toBeInstanceOf(AbortSignal);
  });

  test("shows skeletons with an accessible loading status while the request is pending", () => {
    mockGet(() => new Promise(() => {}));
    renderPage();

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading users…");
    expect(status.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("renders a row per user with name, email, role and created date", async () => {
    mockGet(() => ok({ users }));
    renderPage();

    const table = await screen.findByRole("table");
    expect(
      within(table)
        .getAllByRole("columnheader")
        .map((th) => th.textContent),
    ).toEqual(["Name", "Email", "Role", "Created"]);

    const rows = within(table).getAllByRole("row").slice(1); // skip the header row
    expect(rows).toHaveLength(users.length);
    users.forEach((user, i) => {
      expect(within(rows[i]!).getAllByRole("cell").map((td) => td.textContent)).toEqual([
        user.name,
        user.email,
        user.role,
        new Date(user.createdAt).toLocaleDateString(),
      ]);
    });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test("styles the role badge differently for admins and agents", async () => {
    mockGet(() => ok({ users }));
    renderPage();

    const adminBadge = await screen.findByText("admin");
    const agentBadge = screen.getByText("agent");
    expect(adminBadge).toHaveAttribute("data-slot", "badge");
    expect(agentBadge).toHaveAttribute("data-slot", "badge");
    expect(adminBadge.className).not.toBe(agentBadge.className);
  });

  test("shows 'No users found' for an empty list", async () => {
    mockGet(() => ok({ users: [] }));
    renderPage();

    expect(await screen.findByText("No users found")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  test.each([
    ["a 403", new AxiosError("Forbidden", "ERR_BAD_REQUEST", undefined, undefined, { status: 403 } as AxiosResponse)],
    ["a 500", new AxiosError("Server error", "ERR_BAD_RESPONSE", undefined, undefined, { status: 500 } as AxiosResponse)],
    ["a network failure", new AxiosError("Network Error", "ERR_NETWORK")],
  ])("shows an error alert on %s", async (_label, error) => {
    mockGet(() => Promise.reject(error));
    renderPage();

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load users");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
