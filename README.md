# TaskFlow Work Block Planner

TaskFlow is a playful personal and school task planner. Turn homework, projects, and everyday plans into a colorful flow of manageable chunks and next steps.

## Prototype

The prototype is a local-first React and TypeScript app inspired by the original flowchart. Create multiple flows, set an explicit overall goal, choose from five simple step types, and track completion per chunk and across the full task. Optional Quick ideas provide ready-to-edit study and writing actions without crowding the type menu. The optional, manually launched How it works tour explains goals, chunks, steps, and progress. Step icons are custom SVGs, Finish steps are checkable, and user-created flows are saved in this browser. Older saved step types are normalized when loaded without losing their custom text or progress.

Examples live as individual JSON files in `app/src/examples/`; they are kept separate from the editor and can be copied into a personal flow.

To run it:

```powershell
cd app
npm install
npm run dev
```

See [docs/PLAN.md](./docs/PLAN.md) for the product, visual direction, architecture, and deferred features.
