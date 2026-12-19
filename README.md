# TaskFlow Work Block Planner

TaskFlow is a friendly, flowchart-inspired planner for school, personal projects, home tasks, and everyday goals. It helps turn a big or hard-to-start task into a clear sequence of small steps.

> **Project status:** Early prototype. Plans are saved in the current browser; accounts, cloud sync, and collaboration are not part of the app yet.

## The goal

Big tasks can feel difficult to begin when the desired outcome is unclear or the first action feels too large. TaskFlow aims to make getting started easier by helping people:

- Describe what they want to accomplish.
- Break that goal into smaller, meaningful chunks.
- Give each chunk a clear outcome and manageable next steps.
- See progress without turning planning into another large task.

TaskFlow is designed for personal and school planning, not workplace project management. The planner should feel encouraging and flexible: plans can change, and the next small step is what matters.

## How we aim to achieve the goal

1. **Start with the overall goal.** Each flow has a prominent place to describe what the person wants to get done, learn, or feel ready for.
2. **Make the plan visible.** Chunks and steps are shown as connected parts of a colorful flow, inspired by the original flowchart.
3. **Keep choices approachable.** The step picker has five broad types: Start, Action, Note, Break, and Finish / End. Optional Quick ideas offer ready-to-edit examples for common actions such as reading, practicing, drafting, and reviewing.
4. **Track progress at the right level.** Each chunk tracks its completed steps, and the flow tracks completed chunks. Finish / End is a checkable terminal step.
5. **Offer guidance without getting in the way.** The optional “How it works” tour can be opened from the navigation when someone wants help. Example flows provide inspiration and can be copied and customized.
6. **Keep the first version simple.** The app is local-first and has no account requirement, server, or administrative interface.

## What the prototype can do

- Create, edit, open, and delete multiple flows.
- Create folders, browse flows by folder, and move flows between folders.
- Import and export individual flows as `.taskflow` files (JSON), and export a flow as a PDF, JPG, or PNG.
- Export a TaskFlow folder as a ZIP of `.taskflow` files; import ZIP archives or regular folders containing `.taskflow` files.
- Reorder chunks and steps with drag-and-drop handles.
- Confirm before deleting a flow.
- Open each saved flow at its own URL; refreshing and browser navigation preserve the selected flow.
- Automatically show the guided tour the first time a flow is created.
- Categorize flows as School, Personal, or Home.
- Set a task title, an explicit overall goal, and optional context.
- Add and edit colored chunks, each with an intended outcome.
- Add steps using the five core types or choose an optional Quick idea.
- Edit step titles, notes, optional spaces or locations, and time estimates; text fields grow to fit and long titles wrap automatically.
- Celebrate when a chunk or the full task is completed.
- End a chunk with a checkable Finish / End step.
- Track completed pieces per chunk and completed chunks for the whole flow.
- Browse example plans and copy one into personal flows.
- Save flows in the current browser using local storage.
- Use a responsive interface with custom SVG artwork and an optional tutorial.

## Getting started

### Requirements

- Node.js 22.12 or newer.
- npm, which is included with Node.js.

### Run the app locally

Open a terminal at the project folder and run:

```powershell
cd app
npm install
npm run dev
```

Vite prints a local address in the terminal. Open that address in a browser to use the app. Keep the terminal process running while developing.

### Build and check the app

Open a terminal at the project folder and run:

```powershell
cd app; npm run build
cd app; npm run lint
```

- `cd app; npm run build` runs the TypeScript project build and creates the production site in `app/dist/`.
- `cd app; npm run lint` checks the source with Oxlint.
- `cd app; npm run preview` serves the production build locally after you have run `cd app; npm run build`.

There is not currently a separate automated unit-test suite.

## How to use TaskFlow

1. Create a flow and give the task a name.
2. Create a folder from **My flows** when you want to group related flows. Select the folder to browse it, and use each flow's folder menu to move it.
3. Write an overall goal in the highlighted goal area.
4. Add or rename chunks to divide the task into parts. Describe what each chunk should accomplish.
5. A new flow starts with Start, Action, Break, Action, and Finish / End steps. Add other steps using the five core types or choose an optional Quick idea.
6. Edit the suggested titles, notes, optional spaces or locations, and time estimates to fit the task. Text fields grow as you type, and the highlighted time control can be changed for each timed step.
7. Check off steps as they are completed. Add a Finish / End step when the chunk has a clear stopping point.
8. Follow progress on the chunk tracker and the overall flow tracker. Update the plan whenever it needs to change.
9. Use **Import flow** on the flows page to add a `.json` or `.taskflow` file. Use **Import folder** to choose between importing a ZIP archive or selecting a regular folder containing `.taskflow` files. For folder imports, choose whether to create a new TaskFlow folder or add the flows to the currently selected folder. Select a TaskFlow folder and choose **Export folder ZIP** to download its flows together. Individual `.taskflow` files contain JSON and can also be opened or edited as JSON. In the editor, use **Export .taskflow** to save the current flow; PDF export opens the browser print dialog, where you can save as PDF.
10. Drag the handle beside a chunk or step to reorder it. Finish / End steps remain at the end of their chunk.

Open **How it works** in the top navigation for a short optional walkthrough. It can be skipped or closed at any time.

## Project structure

```text
.
├── README.md
├── docs/
│   └── PLAN.md
└── app/
    ├── package.json
    └── src/
        ├── App.tsx                 # Screens, editor, navigation, and interactions
        ├── App.css                 # App layout and visual styling
        ├── index.css               # Global styles
        ├── domain/
        │   └── taskflow.ts         # Flow types, defaults, validation, and progress
        └── examples/
            ├── index.ts            # Example catalog and validation
            ├── plan-a-weekend.json
            └── study-for-a-test.json
```

Examples are deliberately stored as separate JSON files rather than embedded in the editor. To add an example, create a JSON file that follows the `FlowExample` shape, then import and register it in `app/src/examples/index.ts`.

## Product and technical direction

- **Audience:** Students and individuals planning schoolwork, personal projects, chores, and everyday tasks.
- **Visual language:** Playful colors, clear connectors, rounded shapes, and readable, high-contrast text inspired by the source flowchart.
- **Frontend:** React and TypeScript, built with Vite.
- **Domain model:** A flow contains ordered chunks; each chunk contains ordered steps. The domain logic is kept in `app/src/domain/taskflow.ts`, separate from the UI.
- **Examples:** Separate JSON files are validated and surfaced through a small catalog module.
- **Persistence:** Browser local storage is used for this prototype. Saved flows are validated and older step types are normalized when loaded.
- **Hosting:** The app is a client-side static site and does not require a server to run. A GitHub-connected host such as Vercel can build from the `app` directory and provide preview deployments for proposed changes.

See [docs/PLAN.md](./docs/PLAN.md) for the fuller product scope, visual guidance, architecture, and possible future directions.

## Data and current limitations

- Flows are saved only in the browser profile where they were created. They do not automatically follow a person to another browser or device.
- Clearing the browser's site data can remove saved flows. Exported `.taskflow` (JSON) files and folder ZIP archives can be used as local backups; cloud backup is not implemented.
- Example plans are bundled with the app and are starting points; using one creates a separate editable copy.
- There are no user accounts, administrator tools, shared plans, or cloud database yet.
- This is a prototype. Try it with real tasks and refine the planning experience before expanding into sync or collaboration.

## Principles for future development

- Keep the core flow calm and easy to understand; make advanced options optional.
- Prefer small, editable plans over rigid workflows or heavy project-management features.
- Keep example content separate from app screens and reusable in the gallery.
- Preserve existing user-entered content when the data model changes.
- Keep controls keyboard-accessible, the layout usable on small screens, and text easy to read.
- Add accounts, shared storage, or administration only when user needs justify the added complexity.

