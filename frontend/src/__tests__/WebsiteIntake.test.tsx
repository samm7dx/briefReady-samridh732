import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { WebsiteIntake } from "@/components/WebsiteIntake";

it("asks payment channels before gateways and excludes stale dependent answers", () => {
  const onAdd = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={onAdd} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Library management website");
  click("Continue");
  click("Decide later");
  click("Memberships");
  click("Continue");
  click("Decide later");
  click("View plans and contact staff");
  click("Continue");
  click("Online");
  click("Continue");
  click("Razorpay");
  click("Back");
  click("Cash");
  click("Continue");
  expect(screen.queryByText("Do you have a payment gateway preference?")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  expect(screen.queryByText("Razorpay")).toBeNull();
  fireEvent.click(screen.getByRole("checkbox"));
  click("Add confirmed answers to request");
  expect(onAdd).toHaveBeenCalledWith(expect.stringContaining("Cash"));
  expect(onAdd.mock.calls[0][0]).not.toContain("Razorpay");
});

it("uses a jacket-thrifting description to suggest retail features and follow-ups", () => {
  render(<WebsiteIntake disabled={false} onAdd={vi.fn()} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Custom application");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A website for browsing my thrifted jackets" } });
  click("Continue");
  for (const name of ["Browse catalogue", "Product details", "Shopping cart", "Delivery or pickup", "Payments", "Bookings"]) {
    expect(screen.getByRole("button", { name })).toBeInTheDocument();
  }
  for (const name of ["Seat management", "Attendance", "Memberships", "Reports"]) {
    expect(screen.queryByRole("button", { name })).toBeNull();
  }
  click("Search and filters");
  click("Continue");
  expect(screen.getByRole("textbox", { name: "How should shoppers narrow their search?" })).toBeInTheDocument();
});

it("rebuilds the feature path and removes old answers when the description changes", () => {
  const onAdd = vi.fn();
  render(<WebsiteIntake disabled={false} onAdd={onAdd} />);
  const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
  click("Business owner");
  click("Continue");
  click("Custom application");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "A library with reading rooms" } });
  click("Continue");
  click("Seat management");
  click("Continue");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "120 seats" } });
  click("Back");
  click("Back");
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Browse thrifted jackets" } });
  click("Continue");
  expect(screen.queryByRole("button", { name: "Seat management" })).toBeNull();
  click("Payments");
  click("Continue");
  click("Cash");
  fireEvent.click(screen.getByRole("button", { name: /Review answers/ }));
  fireEvent.click(screen.getByRole("checkbox"));
  click("Add confirmed answers to request");
  expect(onAdd.mock.calls[0][0]).toContain("Browse thrifted jackets");
  expect(onAdd.mock.calls[0][0]).not.toMatch(/120 seats|Seat management|reading rooms/);
});
