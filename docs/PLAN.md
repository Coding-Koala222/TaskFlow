# TaskFlow Product and Design Plan

## Product direction

TaskFlow is a personal and school task planner. It helps students and individuals turn homework, projects, chores, and other goals into clear, approachable flows of small steps. It is not a workplace project-management product.

The flowchart is the product's visual language: users should be able to see a task unfold as connected, editable chunks and steps. Keep the interface welcoming and playful, with the original diagram's lively palette, rounded shapes, and visible connectors.

## Product model

- **Flow:** a personal task plan with a title, description, category, and ordered chunks.
- **Chunk:** a customizable part of the task with a title, intended outcome, and ordered steps.
- **Step:** an editable action with a type, optional note and time estimate, and completion state.
- **Step types:** keep the editor menu to five broad choices: Start, Action, Note, Break, and Finish/End. Action ideas such as reading, practicing, drafting, and reviewing remain available through an optional compact Quick ideas menu; selecting one creates an editable Action step. Finish is terminal within its chunk and has a completion checkbox.
- **Categories:** school, personal, and home. Keep these lightweight and easy to change.

Start with linear flows. Add branching only when it solves a demonstrated user need.

## First prototype scope

1. A home view for a person's saved flows, with create, open, and delete actions.
2. A flow editor with a clear overall-goal prompt, visually connected chunks, a short step-type menu, optional Quick ideas, and teal add controls.
3. Finish ends a chunk; ordinary steps can be added before it.
4. Each chunk has its own completed-pieces tracker; a Finish step is checkable and counts toward that chunk's completion.
5. A task-level tracker counts completed chunks out of the total chunks.
6. An examples gallery for inspiration. Each example is stored in its own JSON file outside the editor component and can be copied into a person's flows.
7. Browser-local persistence, responsive layout, and keyboard-accessible controls.
8. Bright, friendly styling inspired by the flowchart rather than a generic business dashboard, with distinct colors for successive chunks and custom SVG icons for step types.
9. An optional, manually launched interactive tour with short, skippable steps explaining goals, chunks, step creation, and completion tracking.

## Visual direction

Use the source diagram's charcoal outlines and energetic accents as a starting palette: teal `#d7faf5`, lilac `#dedeff`, green `#66dc17`, yellow `#ffe342`, sky blue `#2dbcf7`, and coral `#fe7070`. Apply colors consistently by node type, retain strong contrast for text and controls, and use connectors to make the sequence legible. Use dark charcoal text on pastel surfaces, avoid pale-gray copy and white text on mid-tone teal, and aim for at least 4.5:1 contrast for text. Keep ordinary copy at 12px or larger, with secondary labels no smaller than 11px. Prefer playful and readable over dense or overly decorative.

## Architecture

- **Frontend:** React + TypeScript with Vite; keep the first version dependency-light.
- **Domain:** typed flows, chunks, and steps with editing rules kept separate from presentation.
- **Examples:** one JSON file per example under `app/src/examples/`, with a small catalog module for the examples page. Never embed example workflows in the editor component.
- **Persistence:** versioned browser-local storage for the prototype. Validate saved flows and normalize legacy step types to Action while preserving user-edited content and completion state.
- **Accounts and administration:** explicitly deferred. Introduce authentication, shared storage, and admin tools only when there is a concrete need.
- **Quality:** build and lint the app after changes; add focused tests for flow editing and terminal-step rules as test infrastructure is introduced.

## Later possibilities

Test the editor with real school and personal tasks first. Then consider a "next small step" view, templates, reorder controls, due dates, optional timers, and sync. Keep these optional so the core planner stays calm and easy to start using.
