/**
 * A way of working told in order, as plain lines beside their heading. The order is in the words
 * and the list itself, so it needs no numbered badges.
 */
export function Walk({ id, title, steps }: { id: string; title: string; steps: [title: string, text: string][] }) {
  return (
    <section className="card grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-3 lg:grid-cols-[minmax(0,0.55fr)_minmax(0,1fr)]" aria-labelledby={id}>
      <h2 id={id} className="max-w-[16ch] text-2xl font-semibold">
        {title}
      </h2>
      <ol className="divide-y divide-line-2">
        {steps.map(([name, text]) => (
          <li key={name} className="grid grid-cols-1 gap-x-8 gap-y-0.5 py-3.5 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <h3 className="font-medium">{name}</h3>
            <p className="text-ink-2">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
