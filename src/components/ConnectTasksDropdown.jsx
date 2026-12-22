import { MultiSelectMenu } from "./SelectMenu";

// Select-style control for choosing which daily task(s) a roadmap connects to.
// Same look as Weekly off and "How do you want to follow it?" — no checkboxes.
export default function ConnectTasksDropdown({ options = [], selected = [], onToggle, label = "Connect to task(s)" }) {
  return (
    <MultiSelectMenu
      label={label}
      options={options.map((name) => ({ value: name, label: name }))}
      selected={selected}
      onToggle={onToggle}
      placeholder="Select task(s)"
      emptyText="No daily tasks yet. Create a timetable or a daily task first."
    />
  );
}
