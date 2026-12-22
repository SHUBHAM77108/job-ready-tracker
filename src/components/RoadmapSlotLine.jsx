import { BookOpen, Check } from "lucide-react";

// Shown inside a daily task that is connected to a roadmap: today's topic for
// that roadmap, as one clean line inside the task card (not a separate task).
// `entries` comes from linkedRoadmapTopics(): one entry per connected roadmap,
// so a task linked to two roadmaps shows both topics, clearly labelled.
export default function RoadmapSlotLine({ entries = [], topics, onAdd }) {
  const list = entries.length
    ? entries
    : topics
      ? [{ roadmapId: "legacy", roadmapName: "Roadmap", topics, slotIndex: 0, slotCount: 1 }]
      : [];
  if (!list.length) return null;
  return (
    <span className="slot-topics">
      {list.map((entry) => (
        <span className="slot-topic" key={entry.roadmapId}>
          <BookOpen size={13} />
          <span className="slot-topic-text">
            <small className="slot-topic-label">
              {entry.roadmapName}
              {entry.slotCount > 1 ? ` · slot ${entry.slotIndex + 1} of ${entry.slotCount}` : ""}
              {" — aaj ka topic"}
            </small>
            {entry.topics.length ? (
              <span className="slot-chips">
                {entry.topics.map((t) => (
                  <span key={t.id} className={`slot-chip ${t.completed ? "is-done" : ""}`}>
                    {t.completed && <Check size={11} strokeWidth={3} />}
                    {t.title}
                  </span>
                ))}
              </span>
            ) : (
              <span className="slot-topic-empty">
                Aaj is roadmap ka koi topic nahi hai (off day ho sakta hai)
                {onAdd && (
                  <button type="button" className="slot-link" onClick={(e) => { e.stopPropagation(); onAdd(); }}>
                    Roadmap kholo
                  </button>
                )}
              </span>
            )}
          </span>
        </span>
      ))}
    </span>
  );
}
