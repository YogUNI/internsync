// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { PlanTask } from "@/lib/api/client";

import { PetaView } from "./peta-view";

afterEach(cleanup);

const TODAY = new Date(2026, 11, 25); // 25 Des 2026

const TASKS: PlanTask[] = [
  {
    id: "t-1",
    title: "Cek ulang syarat & kontak rekruter",
    description: null,
    due_date: "2026-12-27",
    status: "done",
    source: "template",
    template_key: "cek_syarat",
    sort_order: 0,
    urgent: true,
  },
  {
    id: "t-2",
    title: "Susun portofolio tulisan (3 contoh)",
    description: "Pilih tiga karya terbaikmu dalam satu PDF.",
    due_date: "2027-01-08",
    status: "todo",
    source: "gap",
    template_key: "make_portfolio",
    sort_order: 1,
    urgent: false,
  },
  {
    id: "t-3",
    title: "Minta surat pengantar dari prodi",
    description: null,
    due_date: "2026-12-26",
    status: "todo",
    source: "guide",
    template_key: null,
    sort_order: 2,
    urgent: true,
  },
];

describe("PetaView (S4 Peta Persiapan)", () => {
  it("renders Deep Navy header, clickable stepper, reminder status, and hides Dari templat jargon", () => {
    render(
      <PetaView
        postingId="post-1"
        extractionId="ext-77"
        title="PR Intern"
        company="PT Contoh Media Nusantara"
        deadline="2027-01-20"
        remindersEnabled
        tasks={TASKS}
        today={TODAY}
        adding={false}
        onToggle={vi.fn()}
        onChangeDue={vi.fn()}
        onAddTask={vi.fn()}
        onOpenGuide={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "PR Intern" }),
    ).toBeInTheDocument();
    expect(screen.getByText("PT Contoh Media Nusantara")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Lembar bedah/ }),
    ).toHaveAttribute("href", "/hasil/ext-77");
    expect(
      screen.getByRole("link", { name: /Cek kelayakan/ }),
    ).toHaveAttribute("href", "/kelayakan/post-1");
    expect(
      screen.getByRole("link", { name: /Latihan wawancara untuk posisi ini/ }),
    ).toHaveAttribute("href", "/latihan?posting=post-1");
    expect(screen.getByText("H-26")).toBeInTheDocument();
    expect(screen.getByText("1 dari 3 selesai")).toBeInTheDocument();
    expect(
      screen.getByText(/Pengingat email H-7, H-3, dan H-1 sebelum tenggat aktif/),
    ).toBeInTheDocument();

    // No "Dari templat" clutter on default template tasks
    expect(screen.queryByText("Dari templat")).toBeNull();
    expect(screen.getByText("Dari cek kelayakan")).toBeInTheDocument();
    expect(screen.getByText("Dari panduan kampus")).toBeInTheDocument();

    expect(
      screen.getByTestId("peta-mascot").getAttribute("src"),
    ).toContain("laptop.webp");

    const items = screen.getAllByTestId("plan-task");
    expect(items).toHaveLength(3);
    expect(within(items[0]).queryByText("Mendesak")).toBeNull();
    expect(within(items[2]).getByText("Mendesak")).toBeInTheDocument();
  });

  it("swaps mascot to excited and shows 1-click stage button when 100% done", () => {
    const onChangeAppStatus = vi.fn();
    render(
      <PetaView
        postingId="post-1"
        title="PR Intern"
        company={null}
        deadline="2027-01-20"
        appStatus="preparing"
        tasks={TASKS.map((item) => ({ ...item, status: "done" }))}
        today={TODAY}
        adding={false}
        onToggle={vi.fn()}
        onChangeDue={vi.fn()}
        onChangeAppStatus={onChangeAppStatus}
        onAddTask={vi.fn()}
        onOpenGuide={vi.fn()}
      />,
    );

    expect(
      screen.getByTestId("peta-mascot").getAttribute("src"),
    ).toContain("excited.webp");

    const readyButtons = screen.getAllByRole("button", {
      name: /Tandai Siap Melamar/,
    });
    expect(readyButtons.length).toBeGreaterThan(0);
    fireEvent.click(readyButtons[0]);
    expect(onChangeAppStatus).toHaveBeenCalledWith("ready");
  });

  it("filters tasks with compact pills and fires toggle, add task, and open guide callbacks", () => {
    const onToggle = vi.fn();
    const onAddTask = vi.fn();
    const onOpenGuide = vi.fn();

    render(
      <PetaView
        postingId="post-1"
        title="PR Intern"
        company="PT Contoh Media Nusantara"
        deadline="2027-01-20"
        tasks={TASKS}
        today={TODAY}
        adding={false}
        onToggle={onToggle}
        onChangeDue={vi.fn()}
        onAddTask={onAddTask}
        onOpenGuide={onOpenGuide}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /^Selesai/ }));
    expect(screen.getAllByTestId("plan-task")).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: /^Belum/ }));
    expect(screen.getAllByTestId("plan-task")).toHaveLength(2);

    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "Susun portofolio tulisan (3 contoh)",
      }),
    );
    expect(onToggle).toHaveBeenCalledWith(TASKS[1], true);

    fireEvent.change(screen.getByLabelText("Judul tugas"), {
      target: { value: "Minta tanda tangan kaprodi" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Tambah tugas/ }));
    expect(onAddTask).toHaveBeenCalledWith("Minta tanda tangan kaprodi", "");

    fireEvent.click(
      screen.getByRole("button", { name: /Unggah PDF \/ tempel panduan/ }),
    );
    expect(onOpenGuide).toHaveBeenCalledOnce();
  });

  it("requires confirmation before deleting a task or changing job type, and supports inline date chip", () => {
    const onEditTask = vi.fn();
    const onDeleteTask = vi.fn();
    const onUpdateDeadline = vi.fn();
    const onChangeJobType = vi.fn();
    const onChangeDue = vi.fn();

    const staleTasks: PlanTask[] = [
      {
        ...TASKS[1],
        urgent: true,
      },
    ];

    render(
      <PetaView
        postingId="post-1"
        title="PR Intern"
        company="PT Contoh Media Nusantara"
        deadline="2027-01-20"
        jobType="mandiri"
        tasks={staleTasks}
        today={TODAY}
        adding={false}
        onToggle={vi.fn()}
        onChangeDue={onChangeDue}
        onEditTask={onEditTask}
        onDeleteTask={onDeleteTask}
        onUpdateDeadline={onUpdateDeadline}
        onChangeJobType={onChangeJobType}
        onAddTask={vi.fn()}
        onOpenGuide={vi.fn()}
      />,
    );

    expect(screen.queryByText("Mendesak")).toBeNull();

    // Click date chip to reveal inline date input
    fireEvent.click(
      screen.getByRole("button", {
        name: "Atur tanggal Susun portofolio tulisan (3 contoh)",
      }),
    );
    fireEvent.change(
      screen.getByLabelText("Tanggal Susun portofolio tulisan (3 contoh)"),
      { target: { value: "2027-01-10" } },
    );
    expect(onChangeDue).toHaveBeenCalledWith(staleTasks[0], "2027-01-10");

    // Edit title inline
    fireEvent.click(
      screen.getByRole("button", {
        name: "Ubah judul Susun portofolio tulisan (3 contoh)",
      }),
    );
    fireEvent.change(screen.getByLabelText("Edit judul tugas"), {
      target: { value: "Susun portofolio PDF (5 contoh)" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan judul tugas" }));
    expect(onEditTask).toHaveBeenCalledWith(
      staleTasks[0],
      "Susun portofolio PDF (5 contoh)",
    );

    // Delete task opens confirmation dialog first
    fireEvent.click(
      screen.getByRole("button", {
        name: "Hapus tugas Susun portofolio tulisan (3 contoh)",
      }),
    );
    expect(onDeleteTask).not.toHaveBeenCalled();
    const deleteDialog = screen.getByTestId("delete-task-dialog");
    fireEvent.click(
      within(deleteDialog).getByRole("button", { name: "Ya, hapus tugas" }),
    );
    expect(onDeleteTask).toHaveBeenCalledWith(staleTasks[0]);

    // Update deadline
    fireEvent.change(screen.getByLabelText("Tenggat lamaran"), {
      target: { value: "2027-02-01" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Simpan" }));
    expect(onUpdateDeadline).toHaveBeenCalledWith("2027-02-01");

    // Change job type opens confirmation dialog first
    fireEvent.change(screen.getByLabelText("Jalur magang"), {
      target: { value: "wajib_kuliah" },
    });
    expect(onChangeJobType).not.toHaveBeenCalled();
    const jobDialog = screen.getByTestId("change-jobtype-dialog");
    fireEvent.click(
      within(jobDialog).getByRole("button", { name: "Ya, ganti jalur" }),
    );
    expect(onChangeJobType).toHaveBeenCalledWith("wajib_kuliah");
  });

  it("supports Simpan ke Kalender button (no .ics jargon) and personal application notes", () => {
    const onExportIcs = vi.fn();
    const onSaveNotes = vi.fn();

    render(
      <PetaView
        postingId="post-1"
        title="PR Intern"
        company="PT Contoh Media Nusantara"
        deadline="2027-01-20"
        tasks={TASKS}
        today={TODAY}
        adding={false}
        notes="Portal: karir.contoh.co.id"
        onToggle={vi.fn()}
        onChangeDue={vi.fn()}
        onAddTask={vi.fn()}
        onOpenGuide={vi.fn()}
        onExportIcs={onExportIcs}
        onSaveNotes={onSaveNotes}
      />,
    );

    const exportButton = screen.getByRole("button", {
      name: /Simpan ke Kalender/,
    });
    expect(exportButton).toBeEnabled();
    fireEvent.click(exportButton);
    expect(onExportIcs).toHaveBeenCalledOnce();

    const saveNotesButton = screen.getByRole("button", {
      name: "Simpan catatan",
    });
    expect(saveNotesButton).toBeDisabled();

    fireEvent.change(screen.getByLabelText("Catatan pribadi lamaran"), {
      target: { value: "Portal: karir.contoh.co.id | HR: Bu Dina" },
    });
    expect(saveNotesButton).toBeEnabled();
    fireEvent.click(saveNotesButton);
    expect(onSaveNotes).toHaveBeenCalledWith(
      "Portal: karir.contoh.co.id | HR: Bu Dina",
    );
  });

  it("shows compact inline deadline setter banner when deadline and dated tasks are missing", () => {
    const onUpdateDeadline = vi.fn();
    render(
      <PetaView
        postingId="post-1"
        title="PR Intern"
        company={null}
        deadline={null}
        tasks={[{ ...TASKS[0], due_date: null, status: "todo" }]}
        today={TODAY}
        adding={false}
        onToggle={vi.fn()}
        onChangeDue={vi.fn()}
        onUpdateDeadline={onUpdateDeadline}
        onAddTask={vi.fn()}
        onOpenGuide={vi.fn()}
        onExportIcs={vi.fn()}
      />,
    );

    const banner = screen.getByTestId("inline-deadline-banner");
    expect(banner).toBeInTheDocument();
    fireEvent.change(within(banner).getByLabelText("Atur tenggat lamaran"), {
      target: { value: "2027-03-15" },
    });
    fireEvent.click(
      within(banner).getByRole("button", { name: "Simpan tenggat" }),
    );
    expect(onUpdateDeadline).toHaveBeenCalledWith("2027-03-15");
  });
});
