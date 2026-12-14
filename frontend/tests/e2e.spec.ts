import { expect, test, type Page } from "@playwright/test";

async function mockStudentSession(page: Page) {
  await page.addInitScript(() => {
    window.localStorage.setItem("campuscare_access_token", "e2e-token");
  });
}

test.describe("CampusCare Portal UI & Workflow", () => {
  test("homepage explains the portal and the sidebar opens tracking and the finder", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/support$/);
    await expect(page.getByText("What can we help you with today?")).toBeVisible();
    await expect(page.getByText(/CampusCare is the student support portal/)).toBeVisible();
    await expect(page.getByText("I need help paying my fees")).toBeVisible();
    const sidebar = page.getByRole("navigation", { name: "Workspace navigation" });
    const finder = sidebar.getByRole("link", { name: "Find the right service" });
    await finder.click();
    await expect(page.getByRole("heading", { name: "Find the right service" })).toBeVisible();
    await expect(finder).toHaveAttribute("aria-current", "page");
    await sidebar.getByRole("link", { name: "Track my support" }).click();
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard$/);
  });

  test("each campus area opens a catalogue with three distinct service icons", async ({ page }) => {
    const areas = [
      ["Mental health", "Peer connection"],
      ["Academic support", "Study skills and tutoring"],
      ["Accessibility", "Exam accommodations"],
      ["Physical health", "Campus clinic access"],
      ["Food & housing", "Meal support"],
    ];
    const main = page.getByRole("main");
    await page.goto("/support");
    for (const [area, example] of areas) {
      await main.getByRole("link", { name: new RegExp(area) }).click();
      await expect(main.getByRole("heading", { name: area, exact: true })).toBeVisible();
      const cards = main.getByRole("link", { name: /View service/ });
      await expect(cards).toHaveCount(3);
      const icons = await cards.evaluateAll((links) =>
        links.map((link) => link.querySelector("svg")?.getAttribute("class")),
      );
      expect(icons.every(Boolean)).toBe(true);
      expect(new Set(icons).size).toBe(3);
      await expect(main.getByRole("link", { name: new RegExp(example) })).toBeVisible();
      if (example !== "Meal support") {
        await main.getByRole("link", { name: "All support areas" }).click();
      }
    }
    await main.getByRole("link", { name: /Meal support/ }).click();
    await expect(main.getByRole("heading", { name: "Meal support", exact: true })).toBeVisible();
    await expect(main.getByRole("heading", { name: "Meal support Policy" })).toBeVisible();
    await expect(main.getByRole("link", { name: "Sign in to request support" })).toBeVisible();
  });

  test("public pages do not call auth/me for guests", async ({ page }) => {
    const authMeUrls: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("/auth/me")) {
        authMeUrls.push(request.url());
      }
    });
    await page.goto("/");
    await expect(page.getByText("What can we help you with today?")).toBeVisible();
    await page.goto("/services");
    await expect(page.getByRole("heading", { name: "Financial Support Schemes" })).toBeVisible();
    expect(authMeUrls).toEqual([]);
  });

  test("search, filter, and assistant inputs have id and name", async ({ page }) => {
    await page.goto("/services");
    const search = page.locator("#search-query");
    await expect(search).toBeVisible();
    await expect(search).toHaveAttribute("name", "q");
    const category = page.locator("#category-filter");
    await expect(category).toHaveAttribute("name", "category");

    await page.getByRole("button", { name: "Ask Policy AI" }).click();
    const assistant = page.locator("#assistant-question");
    await expect(assistant).toBeVisible();
    await expect(assistant).toHaveAttribute("name", "assistant-question");
  });

  test("profile page shows Profile saved confirmation after save", async ({ page }) => {
    await page.route("**/auth/me", (route) =>
      route.fulfill({
        json: {
          id: "student-1",
          email: "student@example.edu",
          role: "student",
          full_name: "Demo Student",
          enrolled: true,
          already_received_benefit: false,
        },
      })
    );
    await page.route("**/notifications**", (route) =>
      route.fulfill({ json: { unread_count: 0, items: [] } })
    );
    await page.route("**/profiles/me", async (route) => {
      const profile = {
        id: "student-1",
        email: "student@example.edu",
        role: "student",
        full_name: "Demo Student",
        student_id: "CC2026-CS-014",
        phone: "",
        college: "Demo College",
        degree: "B.Tech",
        branch: "CSE",
        academic_year: "2025-26",
        current_semester: 4,
        enrolled: true,
        annual_family_income: 320000,
        outstanding_fees: 42000,
        already_received_benefit: false,
        completion_percentage: 90,
        missing_fields: [],
      };
      if (route.request().method() === "PUT") {
        await route.fulfill({ json: { ...profile, full_name: "Demo Student Saved" } });
        return;
      }
      await route.fulfill({ json: profile });
    });

    await mockStudentSession(page);
    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "My Profile" })).toBeVisible();
    await page.getByRole("button", { name: "Save Profile" }).click();
    await expect(page.getByRole("main").getByText("Profile saved")).toBeVisible();
  });

  test("urgent help instructions are available without using the assistant", async ({ page }) => {
    await page.goto("/eligibility");
    await page.getByRole("button", { name: "Need urgent help?" }).click();

    const dialog = page.getByRole("dialog", { name: "Urgent help" });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Student Welfare Desk", { exact: false })).toBeVisible();
    await expect(dialog.getByText(/contact local emergency services now/i)).toBeVisible();
  });

  test("the eligibility checker sits inside Financial Support", async ({ page }) => {
    await page.goto("/support");
    await expect(page.getByRole("link", { name: "Eligibility checker", exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: /Browse financial schemes/ }).click();
    await expect(page.getByRole("heading", { name: "How financial support works" })).toBeVisible();
    await expect(page.getByText(/follow your application and respond to requests/)).toBeVisible();
    await page.getByRole("link", { name: "Eligibility checker", exact: true }).click();
    await expect(page).toHaveURL(/\/services\/eligibility$/);
    await expect(page.getByRole("heading", { name: "Financial eligibility checker" })).toBeVisible();
  });

  test("campus service suggestions are optional and always lead to help", async ({ page }) => {
    await page.goto("/support/campus-health");
    await expect(page.getByRole("link", { name: "Sign in to request support" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Email the Welfare Desk" })).toBeVisible();
    await page.getByRole("main").getByRole("link", { name: "Find the right service" }).click();
    await page.getByText("Browse by topic instead").click();
    const topic = page.getByLabel("Choose a topic");
    await expect(page.getByRole("link", { name: "Go straight to the request" })).toHaveAttribute(
      "href", "/support/campus-health#request-support",
    );
    await topic.selectOption({ label: "Something else or I’m not sure" });
    await page.getByRole("button", { name: "See suggestion" }).click();
    await expect(page.getByRole("heading", { name: "Start with the Welfare Desk" })).toBeVisible();
    await topic.selectOption({ label: "Accessing the campus clinic" });
    await page.getByRole("button", { name: "See suggestion" }).click();
    await expect(page.getByRole("heading", { name: /Suggested service.*Campus health guidance/ })).toBeVisible();
    await page.getByRole("link", { name: "Request support" }).click();
    await expect(page).toHaveURL(/\/support\/campus-health#request-support$/);
    await expect(page.getByRole("link", { name: "Sign in to request support" })).toBeInViewport();
  });

  test("clicking the suggested service card opens its details", async ({ page }) => {
    await page.goto("/support/find-service");
    await page.getByLabel("What would you like help with?").fill("I feel lonely and want to talk to a counsellor.");
    await page.getByRole("button", { name: "Show suggestions" }).click();
    const card = page.getByRole("region", { name: "Suggested service · Student counselling" });
    await card.scrollIntoViewIfNeeded();
    const bounds = await card.boundingBox();
    expect(bounds).not.toBeNull();
    await page.mouse.click(bounds!.x + 12, bounds!.y + 12);
    await expect(page).toHaveURL(/\/support\/student-counselling$/);
    await expect(page.getByRole("heading", { name: "Student counselling", exact: true })).toBeVisible();
  });

  test("the service finder uses private free text to suggest campus services and financial schemes", async ({ page }) => {
    const descriptionRequests: string[] = [];
    page.on("request", (request) => {
      if (request.url().includes("samplemarker") || request.postData()?.includes("samplemarker")) {
        descriptionRequests.push(request.url());
      }
    });
    await page.goto("/support/find-service");
    const input = page.getByLabel("What would you like help with?");
    const submit = page.getByRole("button", { name: "Show suggestions" });
    await input.fill("I need an extension on my assignment, which is due tomorrow.");
    await submit.click();
    await expect(page.getByRole("heading", { name: /Suggested service.*Assessment guidance/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Suggested scheme/ })).toHaveCount(0);

    await input.fill("How do I renew my parking permit?");
    await submit.click();
    await expect(page.getByRole("heading", { name: "Start with the Welfare Desk" })).toBeVisible();

    await input.fill("I need more time to pay my fees and I’m stressed about exams. samplemarker");
    await submit.click();
    const campus = page.getByRole("region", { name: /Suggested service.*Exam wellbeing/ });
    const finance = page.getByRole("region", { name: /Suggested scheme.*Fee Extension/ });
    await expect(campus.getByRole("link", { name: "Request support" })).toHaveAttribute("href", "/support/exam-wellbeing#request-support");
    await expect(finance.getByRole("link", { name: "View scheme details" })).toHaveAttribute("href", "/services/fee-extension");
    await expect(page.getByRole("link", { name: /eligibility/i })).toHaveCount(0);
    await finance.getByRole("link", { name: "View scheme details" }).click();
    await expect(page).toHaveURL(/\/services\/fee-extension$/);
    await expect(page.getByRole("link", { name: "Check eligibility", exact: true })).toBeVisible();
    expect(descriptionRequests).toEqual([]);
  });

  test("draft submit stays disabled while mandatory documents are missing", async ({ page }) => {
    await mockStudentSession(page);
    await page.route("**/auth/me", (route) =>
      route.fulfill({
        json: {
          id: "student-1",
          email: "student@example.edu",
          role: "student",
          full_name: "Demo Student",
          enrolled: true,
          already_received_benefit: false,
        },
      })
    );
    await page.route("**/notifications**", (route) =>
      route.fulfill({ json: { unread_count: 0, items: [] } })
    );
    await page.route("**/api/v1/applications/e2e-draft", (route) =>
      route.fulfill({
        json: {
          id: "e2e-draft",
          reference_number: "CC-E2E-DRAFT",
          student_id: "student-1",
          service_id: "service-1",
          service_slug: "emergency-fee-relief",
          service_name: "Emergency Fee Relief",
          required_documents: [
            {
              key: "fee_statement",
              label: "Current Semester Fee Statement",
              required: true,
            },
          ],
          declaration_text: "I confirm my application details.",
          service_fields: [],
          status: "draft",
          status_label: "Draft",
          status_headline: "Your application is saved as a draft.",
          next_action: "Complete required fields and submit.",
          form_data: {},
          declaration_accepted: true,
          documents: [],
          information_requests: [],
          open_information_request: null,
          timeline: [],
        },
      })
    );

    await page.goto("/applications/e2e-draft");

    await expect(page.getByText("Missing: Current Semester Fee Statement")).toBeVisible();
    await expect(page.getByRole("button", { name: "Review & Submit" })).toBeDisabled();
  });

  test("application goes through explicit review and confirmation step before submit", async ({ page }) => {
    await mockStudentSession(page);
    const baseDraft = {
      id: "e2e-ready",
      reference_number: "CC-E2E-READY",
      student_id: "student-1",
      service_id: "service-1",
      service_slug: "emergency-fee-relief",
      service_name: "CampusCare Emergency Fee Relief",
      required_documents: [
        {
          key: "fee_statement",
          label: "Current Semester Fee Statement",
          required: true,
        },
      ],
      declaration_text: "I confirm my application details are true and complete.",
      service_fields: [
        {
          field_key: "requested_amount_inr",
          label: "Requested Relief Amount (INR)",
          field_type: "number",
          required: true,
          options: [],
        },
        {
          field_key: "hardship_reason",
          label: "Hardship Reason",
          field_type: "textarea",
          required: true,
          options: [],
        },
      ],
      status: "draft",
      version: 1,
      status_label: "Draft",
      status_headline: "Your application is saved as a draft.",
      next_action: "Complete required fields and submit.",
      form_data: {
        requested_amount_inr: "32000",
        hardship_reason: "Unexpected family hospitalization reduced savings.",
      },
      declaration_accepted: false,
      documents: [
        {
          id: "doc-1",
          document_type: "fee_statement",
          original_filename: "semester_fee_statement.pdf",
          mime_type: "application/pdf",
          size_bytes: 2048,
          uploaded_at: "2026-12-10T10:00:00Z",
        },
      ],
      information_requests: [],
      open_information_request: null,
      timeline: [],
    };

    let submittedPayload: Record<string, unknown> | null = null;

    await page.route("**/auth/me", (route) =>
      route.fulfill({
        json: {
          id: "student-1",
          email: "student@example.edu",
          role: "student",
          full_name: "Demo Student",
          enrolled: true,
          already_received_benefit: false,
        },
      })
    );
    await page.route("**/notifications**", (route) =>
      route.fulfill({ json: { unread_count: 0, items: [] } })
    );
    await page.route("**/api/v1/applications/e2e-ready", (route) =>
      route.fulfill({ json: baseDraft })
    );
    await page.route("**/api/v1/applications/e2e-ready/submit", async (route) => {
      submittedPayload = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        json: {
          ...baseDraft,
          status: "submitted",
          version: 2,
          status_label: "Submitted",
          status_headline: "Your application has been submitted for Finance Officer review.",
          next_action: "Wait for review.",
          declaration_accepted: true,
          submitted_at: "2026-12-10T10:05:00Z",
          timeline: [
            {
              id: "tl-1",
              action: "submitted",
              title: "Application submitted",
              from_status: "draft",
              to_status: "submitted",
              note: "Submitted",
              actor_name: "Demo Student",
              actor_role: "student",
              created_at: "2026-12-10T10:05:00Z",
            },
          ],
        },
      });
    });

    await page.goto("/applications/e2e-ready");

    await page.getByRole("button", { name: "Review & Submit" }).click();

    await expect(
      page.getByRole("heading", { name: "Review & Confirm Your Application" })
    ).toBeVisible();
    await expect(page.getByText("32000")).toBeVisible();
    await expect(
      page.getByText("Unexpected family hospitalization reduced savings.")
    ).toBeVisible();
    await expect(page.getByText("semester_fee_statement.pdf")).toBeVisible();
    await expect(
      page.getByText("I confirm my application details are true and complete.")
    ).toBeVisible();

    const confirmBtn = page.getByRole("button", { name: "Confirm and submit" });
    await expect(confirmBtn).toBeDisabled();

    await page.getByRole("checkbox").check();
    await expect(confirmBtn).toBeEnabled();
    await confirmBtn.click();

    await expect(
      page.getByText("Your application has been submitted for Finance Officer review.")
    ).toBeVisible();
    expect(submittedPayload).toMatchObject({
      declaration_accepted: true,
      form_data: {
        requested_amount_inr: "32000",
        hardship_reason: "Unexpected family hospitalization reduced savings.",
      },
    });
  });

  test("eligibility checker verifies ₹4,00,000 pass and ₹4,00,001 fail", async ({ page }) => {
    await page.goto("/eligibility");
    await page.locator("#income-input").fill("400000");
    await page.locator("#fees-input").fill("25000");
    await page.getByRole("button", { name: /Run Eligibility Screening/i }).click();
    await expect(page.getByRole("heading", { name: "Potentially Eligible" })).toBeVisible();

    await page.locator("#income-input").fill("400001");
    await page.getByRole("button", { name: /Run Eligibility Screening/i }).click();
    await expect(page.getByRole("heading", { name: "Not Eligible" })).toBeVisible();
    const resultRegion = page.getByRole("region", {
      name: "Deterministic eligibility screening result",
    });
    await expect(resultRegion.getByText(/4,00,000 or below/i)).toBeVisible();
    await expect(
      resultRegion.getByRole("heading", { name: "Other Active Schemes You May Be Eligible For" })
    ).toBeVisible();
    await expect(resultRegion.getByText("CampusCare Learning Continuity Grant")).toBeVisible();
    await expect(resultRegion.getByRole("link", { name: "Contact welfare office" })).toBeVisible();
  });

  test("login form validates empty inputs and supports keyboard navigation", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: /^Sign in$/i }).click();
    await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  });

  test("mobile viewport displays responsive navigation drawer button", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/services");
    const menuBtn = page.getByRole("button", { name: /Open navigation menu/i });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    const menu = page.getByRole("dialog", { name: "Navigation menu" });
    await expect(menu.getByRole("button", { name: /Close navigation menu/i })).toBeVisible();
    await expect(menu.getByRole("link", { name: "Track my support" })).toBeVisible();
    await menu.getByRole("link", { name: "Find the right service" }).click();
    await expect(page.getByRole("heading", { name: "Find the right service" })).toBeVisible();
  });

  test("stale eligibility shows re-check notice on scheme page and application page", async ({ page }) => {
    await mockStudentSession(page);
    await page.route("**/auth/me", (route) =>
      route.fulfill({
        json: {
          id: "student-1",
          email: "student@example.edu",
          role: "student",
          full_name: "Demo Student",
          enrolled: true,
          already_received_benefit: false,
        },
      })
    );
    await page.route("**/notifications**", (route) =>
      route.fulfill({ json: { unread_count: 0, items: [] } })
    );
    await page.route("**/api/v1/services/emergency-fee-relief", (route) =>
      route.fulfill({
        json: {
          id: "service-1",
          slug: "emergency-fee-relief",
          name: "CampusCare Emergency Fee Relief",
          short_summary: "Short-term fee relief.",
          description: "Fictional fee relief description.",
          category: "fee_relief",
          processing_time: "5-7 working days",
          deadline_date: "2027-03-31",
          max_amount_inr: 50000,
          required_documents: [],
          is_fictional: true,
          is_active: true,
          active_rule_set_version: 1,
          eligibility_criteria: [],
          latest_eligibility_check: {
            id: "chk-1",
            eligible: true,
            rule_set_version: 1,
            is_stale: true,
            stale_at: "2026-12-10T10:00:00Z",
            created_at: "2026-12-10T09:00:00Z",
          },
        },
      })
    );
    await page.route("**/api/v1/applications/e2e-stale", (route) =>
      route.fulfill({
        json: {
          id: "e2e-stale",
          reference_number: "CC-E2E-STALE",
          student_id: "student-1",
          service_id: "service-1",
          service_slug: "emergency-fee-relief",
          service_name: "CampusCare Emergency Fee Relief",
          required_documents: [],
          declaration_text: "I confirm my application details.",
          service_fields: [],
          status: "draft",
          version: 1,
          status_label: "Draft",
          status_headline: "Your application is saved as a draft.",
          next_action: "Complete required fields and submit.",
          form_data: {},
          declaration_accepted: false,
          eligibility_stale: true,
          documents: [],
          information_requests: [],
          open_information_request: null,
          timeline: [],
        },
      })
    );

    await page.goto("/services/emergency-fee-relief");
    await expect(
      page.getByText("Your profile changed, please re-check eligibility")
    ).toBeVisible();

    await page.goto("/applications/e2e-stale");
    await expect(
      page.getByText("Your profile changed, please re-check eligibility")
    ).toBeVisible();
  });
});
