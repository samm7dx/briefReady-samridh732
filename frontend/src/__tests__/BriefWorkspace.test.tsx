import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BriefWorkspace } from "@/components/BriefWorkspace";
import type { Finding, GenerateBriefResponse } from "@/lib/types";

const SAMPLE_RESPONSE: GenerateBriefResponse = {
  contract_version: "1.0.0",
  original_request: "🚀 Build a modern website quickly.",
  client_language: "en",
  output_language: "en",
  question_language: "en",
  findings: [
    {
      id: "f-website",
      category: "confirmed",
      state: "verified",
      field_id: "deliverables",
      title: "Website requested",
      description: "The request asks for a website.",
      rationale: "Explicit deliverable.",
      evidence: [
        {
          kind: "source_quote",
          quote: "website",
          start: 17,
          end: 24,
          source: "original_request",
        },
      ],
      conflict_group_id: null,
    },
    {
      id: "f-modern",
      category: "unclear",
      state: "needs_review",
      field_id: "features_constraints",
      title: "Style direction is vague",
      description: "Modern has no visual examples.",
      rationale: "Clarify style.",
      evidence: [
        {
          kind: "source_quote",
          quote: "modern",
          start: 10,
          end: 16,
          source: "original_request",
        },
      ],
      conflict_group_id: null,
    },
    {
      id: "f-pages",
      category: "missing",
      state: "needs_review",
      field_id: "pages_scope",
      title: "Pages and scope",
      description: "To be confirmed",
      rationale: "No pages stated.",
      evidence: [
        {
          kind: "catalogue",
          quote: null,
          start: null,
          end: null,
          source: "catalogue",
        },
      ],
      conflict_group_id: null,
    },
  ],
  editable_brief: {
    title: "Project brief",
    draft_label: "Draft — review before sharing",
    fields: [
      {
        id: "bf-deliverable",
        label: "Deliverable",
        value: "Website",
        status: "confirmed",
        source_finding_ids: ["f-website"],
      },
      {
        id: "bf-pages",
        label: "Pages and scope",
        value: "To be confirmed",
        status: "to_be_confirmed",
        source_finding_ids: ["f-pages"],
      },
    ],
    deliverable_ids: ["d-1"],
    question_ids: ["q-pages"],
  },
  deliverables: [
    {
      id: "d-1",
      title: "Build the requested website",
      description: "Website is explicitly requested.",
      source_finding_ids: ["f-website"],
      kind: "confirmed_scope",
      initial_checked: false,
    },
  ],
  client_questions: [
    {
      id: "q-pages",
      text: "Which pages must the website include?",
      linked_finding_ids: ["f-pages"],
      priority: "P1",
      priority_reason: "Blocks scope and estimation.",
    },
  ],
  review_items: [],
};

describe("BriefWorkspace", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("starts discovery with role and branches to project selection", () => {
    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", {name:"Business owner"}));
    fireEvent.click(screen.getByRole("button", {name:"Continue"}));
    expect(screen.getByRole("button", {name:"Internal tools and operations"})).toBeVisible();
  });

  it("keeps each intake draft and prints the generated brief", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    let finishAnalysis!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((resolve) => { finishAnalysis = resolve; }));
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<BriefWorkspace />);

    fireEvent.click(screen.getByRole("button", { name: "Business owner" }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    const request = screen.getByRole("textbox", { name: "Client Project Request" });
    fireEvent.change(request, { target: { value: "Build a site for jacket resale." } });
    fireEvent.click(screen.getByRole("button", { name: "Guided intake" }));
    expect(screen.getByRole("button", { name: "Internal tools and operations" })).toBeVisible();
    expect(request).not.toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    expect(request).toHaveValue("Build a site for jacket resale.");

    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));
    expect(screen.getByRole("status")).toHaveTextContent("Analyzing request…");
    finishAnalysis(Response.json(SAMPLE_RESPONSE));
    const output = within(await screen.findByRole("article", { name: "Printed project brief" }));
    expect(screen.getByRole("status")).toHaveTextContent("Draft ready");
    expect(screen.queryByRole("button", { name: "Guided intake" })).not.toBeInTheDocument();
    expect(output.getByRole("region", { name: "Client Brief" })).toBeVisible();
    expect(output.queryByRole("link", { name: /Review all questions/ })).not.toBeInTheDocument();
    fireEvent.click(output.getByRole("button", { name: "Developer Brief" }));
    fireEvent.click(output.getByRole("link", { name: /Review all questions/ }));
    expect(output.getByRole("heading", { name: /Client Questions/ })).toBeVisible();
    fireEvent.click(output.getByRole("button", { name: "Print brief" }));
    expect(print).toHaveBeenCalledOnce();
  });

  it("keeps workflow rules open until the client confirms an exact source quote", async () => {
    const original = "🧥 Hold before payment; only reserve after payment.";
    const evidence = ["Hold before payment", "only reserve after payment"].map(quote => {
      const start = Array.from(original.slice(0, original.indexOf(quote))).length;
      return { kind: "source_quote" as const, source: "original_request" as const, quote, start, end: start + quote.length };
    });
    const pending: Finding = {
      ...SAMPLE_RESPONSE.findings[1], id: "f-conflict-workflow-hold", field_id: "workflow-hold", title: "Reservation timing",
      conflict_group_id: "cg-workflow-hold", evidence,
    };
    const chosen: Finding = {
      ...pending, id: "f-resolved-workflow-hold", conflict_group_id: null, category: "confirmed", state: "verified",
      description: evidence[1].quote, evidence: [evidence[1]],
    };
    const field = { id: "bf-workflow-hold", label: "Reservation timing", value: "To be confirmed", status: "to_be_confirmed" as const, source_finding_ids: [pending.id] };
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({
        ...SAMPLE_RESPONSE, original_request: original, findings: [pending],
        editable_brief: { ...SAMPLE_RESPONSE.editable_brief, fields: [field] },
      }))
      .mockResolvedValueOnce(Response.json({
        ...SAMPLE_RESPONSE, original_request: original, findings: [chosen],
        editable_brief: { ...SAMPLE_RESPONSE.editable_brief, fields: [{ ...field, value: chosen.description, status: "confirmed" }] },
      }));
    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    fireEvent.change(screen.getByLabelText("Client Project Request"), { target: { value: original } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));
    const panel = within(await screen.findByRole("region", { name: "Review workflow rules" }));
    const confirm = panel.getByRole("button", { name: "Confirm selected rule" });
    expect(panel.getByRole("radio", { name: "Hold before payment" })).toBeVisible();
    expect(confirm).toBeDisabled();
    fireEvent.click(panel.getByRole("radio", { name: "only reserve after payment" }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fireEvent.click(confirm);
    expect(await panel.findByText("Reservation timing · Client confirmed")).toBeVisible();
    const request = JSON.parse(fetchMock.mock.calls[1][1]!.body as string);
    expect(request.request_text).toBe(original);
    expect(request.workflow_resolutions).toEqual([{
      conflict_id: "cg-workflow-hold", quote: evidence[1].quote, start: evidence[1].start, end: evidence[1].end,
    }]);
    fireEvent.click(screen.getByRole("button", { name: "Developer Brief" }));
    fireEvent.click(screen.getByText("Edit your brief"));
    expect(screen.getByLabelText("Reservation timing")).toHaveValue("only reserve after payment");
    expect(screen.queryByRole("region", { name: "Compare revisions" })).toBeNull();
  });

  it("shows both successful request revisions and flags lost wording in the workspace", async () => {
    const oldRequest = "Build a website. The hold lasts 30 minutes.";
    const newRequest = "Build a website. The hold lasts 15 minutes.";
    const reply = (original_request: string, quote: string) => {
      const start = original_request.indexOf(quote);
      return Response.json({
        ...SAMPLE_RESPONSE, original_request,
        findings: [{
          ...SAMPLE_RESPONSE.findings[0], title: "Reservation expiry", description: quote,
          evidence: [{ kind: "source_quote", source: "original_request", quote, start, end: start + quote.length }],
        }],
      });
    };
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(reply(oldRequest, "30 minutes")).mockResolvedValueOnce(reply(newRequest, "15 minutes"));
    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    const submit = (source: string) => {
      fireEvent.change(screen.getByLabelText("Client Project Request"), { target: { value: source } });
      fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));
    };
    submit(oldRequest);
    await screen.findByRole("heading", { name: "Review your brief" });
    fireEvent.click(screen.getByRole("button", { name: "Return to discovery" }));
    submit(newRequest);
    const review = within(await screen.findByRole("region", { name: "Compare revisions" }));
    expect(review.getByText("Reservation expiry · Needs review")).toBeVisible();
    expect(review.getByText("30 minutes")).toBeVisible();
    fireEvent.click(review.getByText("Read both source versions"));
    expect(review.getByText(oldRequest)).toBeVisible();
    expect(review.getByText(newRequest)).toBeVisible();
  });

  it("shows both sides of a blocker and copies the edited question from the review", async () => {
    const original = "Launch on 15 Dec. Launch on 20 Dec.";
    const conflict = {
      ...SAMPLE_RESPONSE.findings[1],
      id: "f-dates",
      field_id: "dates",
      title: "Conflicting launch dates",
      conflict_group_id: "launch-date",
      evidence: ["15 Dec", "20 Dec"].map((quote) => ({
        kind: "source_quote" as const,
        quote,
        start: original.indexOf(quote),
        end: original.indexOf(quote) + quote.length,
        source: "original_request" as const,
      })),
    };
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({
      ...SAMPLE_RESPONSE,
      original_request: original,
      findings: [conflict],
      client_questions: [{
        ...SAMPLE_RESPONSE.client_questions[0],
        linked_finding_ids: [conflict.id],
        text: "Which date is the launch date?",
      }],
    })));

    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    fireEvent.change(screen.getByLabelText("Client Project Request"), { target: { value: original } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));
    fireEvent.click(await screen.findByRole("button", { name: "Developer Brief" }));
    const review = within(screen.getByRole("region", { name: "Before you quote" }));
    expect(review.getByRole("button", { name: /View source for .*15 Dec/ })).toBeVisible();
    const secondQuote = review.getByRole("button", { name: /View source for .*20 Dec/ });
    secondQuote.focus();
    fireEvent.click(secondQuote);
    expect(screen.getByTestId("highlighted-evidence-span")).toHaveTextContent("20 Dec");
    expect(screen.getByTestId("highlighted-evidence-span")).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Back to finding" }));
    expect(secondQuote).toHaveFocus();

    fireEvent.change(screen.getByLabelText("Edit question q-pages"), { target: { value: "Is launch on 15 or 20 December?" } });
    fireEvent.click(review.getByRole("button", { name: "Copy question" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Is launch on 15 or 20 December?"));
  });

  it("rejects whitespace-only input without calling backend", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));

    const textarea = screen.getByLabelText("Client Project Request");
    fireEvent.change(textarea, { target: { value: "   \n  " } });
    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "CLIENT_EMPTY_INPUT"
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("completes generate, evidence highlight, edit transitions, checklist, and copy", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_RESPONSE), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));

    fireEvent.change(screen.getByLabelText("Client Project Request"), {
      target: { value: "🚀 Build a modern website quickly." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));

    expect(
      await screen.findByText("Draft — review before sharing")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Developer Brief" }));
    document.querySelectorAll("details").forEach(detail => { detail.open = true; });
    // Evidence highlight works with non-BMP emoji prefix
    fireEvent.click(screen.getByRole("button", { name: /Quote: “website”/ }));
    expect(screen.getByTestId("highlighted-evidence-span")).toHaveTextContent(
      "website"
    );

    // Edit brief field -> loses confirmed status
    const delivInput = screen.getByLabelText("Deliverable");
    fireEvent.change(delivInput, { target: { value: "5-page Marketing Site" } });
    expect(screen.getByTestId("field-status-bf-deliverable")).toHaveTextContent(
      "User edited"
    );

    // Edit confirmed finding -> moves out of Confirmed and becomes user_edited
    const confirmedCard = screen.getByTestId("finding-card-f-website");
    fireEvent.click(confirmedCard.querySelector("button:nth-of-type(1)")!);
    fireEvent.change(screen.getByLabelText("Title"), {
      target: { value: "Custom edited scope" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save edit" }));
    expect(screen.getByText("User edited (unverified)")).toBeInTheDocument();
    expect(
      screen.getByText("Original source evidence; interpretation edited")
    ).toBeInTheDocument();

    // Original request remains untouched
    expect(screen.getByTestId("original-request-text")).toHaveTextContent(
      "🚀 Build a modern website quickly."
    );

    // Toggle checklist and edit question
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(screen.getByLabelText("Edit question q-pages"), {
      target: { value: "Which exact 5 pages are needed?" },
    });

    // Copy complete brief reflects edits and checklist
    fireEvent.click(
      screen.getByRole("button", { name: "Copy Developer Brief" })
    );
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain("5-page Marketing Site");
    expect(copied).toContain("[x] Build the requested website");
    expect(copied).toContain("Which exact 5 pages are needed?");
    expect(copied).toContain("🚀 Build a modern website quickly.");
    fireEvent.click(screen.getByRole("button", { name: "Client Brief" }));
    expect(screen.getByRole("region", { name: "Client Brief" })).toHaveTextContent("5-page Marketing Site");
    fireEvent.click(screen.getByRole("button", { name: "Copy Client Brief" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    const clientCopy = writeText.mock.calls[1][0] as string;
    expect(clientCopy).toContain("5-page Marketing Site (please review)");
    expect(clientCopy).toContain("Which exact 5 pages are needed?");
    expect(clientCopy).not.toContain("ORIGINAL REQUEST");
  });

  it("preserves input on API error and supports retry", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: {
              code: "PROVIDER_TIMEOUT",
              message: "The analysis service took too long. Please retry.",
              retryable: true,
              request_id: "req-1234",
            },
          }),
          { status: 504, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(SAMPLE_RESPONSE), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      );

    render(<BriefWorkspace />);
    fireEvent.click(screen.getByRole("button", { name: "Paste request" }));
    const textarea = screen.getByLabelText("Client Project Request");
    fireEvent.change(textarea, {
      target: { value: "🚀 Build a modern website quickly." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Generate Brief" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("PROVIDER_TIMEOUT");
    expect(textarea).toHaveValue("🚀 Build a modern website quickly.");

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(
      await screen.findByText("Draft — review before sharing")
    ).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
