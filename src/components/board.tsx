"use client";

import { startTransition, useOptimistic, useState, type DragEvent, type ReactNode } from "react";
import { taskColumns, type TaskStatus } from "@/lib/task-status";

type Card = { id: string; title: string; status: TaskStatus; content: ReactNode };
type Props = {
  cards: Card[];
  /** Sem isto, o quadro é só leitura. */
  move?: (cardId: string, status: TaskStatus) => Promise<void>;
};

export function Board({ cards: saved, move }: Props) {
  // O card muda de coluna na hora. Se o servidor recusar, volta para onde estava.
  const [cards, moveCard] = useOptimistic(saved, (current, moved: Pick<Card, "id" | "status">) =>
    current.map((card) => (card.id === moved.id ? { ...card, status: moved.status } : card)),
  );
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [target, setTarget] = useState<TaskStatus | null>(null);

  function moveTo(id: string, status: TaskStatus) {
    if (!move || cards.find((card) => card.id === id)?.status === status) return;
    startTransition(async () => {
      moveCard({ id, status });
      await move(id, status);
    });
  }

  function stopDragging() {
    setDraggedId(null);
    setTarget(null);
  }

  const dropZone = (status: TaskStatus) => ({
    onDragOver: (event: DragEvent) => {
      // Ignora arquivos e textos arrastados de fora do quadro.
      if (!draggedId) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      setTarget(status);
    },
    onDragLeave: (event: DragEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setTarget(null);
    },
    onDrop: (event: DragEvent) => {
      if (!draggedId) return;
      event.preventDefault();
      moveTo(draggedId, status);
      stopDragging();
    },
  });

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {taskColumns.map((column) => {
        const items = cards.filter((card) => card.status === column.status);
        return (
          <section
            key={column.status}
            {...dropZone(column.status)}
            className={`flex flex-col gap-2.5 rounded-xl p-3 lg:min-h-80 ${
              target === column.status ? "bg-brand-soft outline-2 outline-brand" : "bg-[#eceef2]"
            }`}
          >
            <h2 className="flex items-center gap-2 px-1 font-semibold">
              <span className={`size-2.5 rounded-full ${column.dot}`} />
              {column.label}
              <span className="rounded-full bg-white px-2 text-xs leading-5 text-muted">{items.length}</span>
            </h2>
            {items.map((card) => (
              <article
                key={card.id}
                draggable={Boolean(move)}
                onDragStart={(event) => {
                  event.dataTransfer.effectAllowed = "move";
                  // O Firefox só começa a arrastar se houver algum dado.
                  event.dataTransfer.setData("text/plain", card.title);
                  setDraggedId(card.id);
                }}
                onDragEnd={stopDragging}
                className={`card relative flex flex-col gap-2.5 p-3 ${move ? "cursor-grab active:cursor-grabbing" : ""} ${
                  draggedId === card.id ? "opacity-50" : ""
                }`}
              >
                {card.content}
                {move && (
                  // Com mouse, basta arrastar. O campo fica para celular e teclado.
                  <select
                    aria-label={`Mover “${card.title}”`}
                    value={card.status}
                    onChange={(event) => moveTo(card.id, event.currentTarget.value as TaskStatus)}
                    className="field min-h-9 text-[13px] pointer-fine:not-focus:sr-only"
                  >
                    {taskColumns.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
                  </select>
                )}
              </article>
            ))}
            {items.length === 0 && <p className="p-3 text-center text-[13px] text-muted">Nenhum card aqui</p>}
          </section>
        );
      })}
    </div>
  );
}
