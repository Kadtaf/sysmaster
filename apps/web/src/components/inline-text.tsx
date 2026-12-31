/** Phrase courte (question, proposition, explication) : seuls `code` et **gras** sont mis en forme, sans bloc ni lien. */
export function InlineText({ children }: { children: string }) {
  return children.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((part, i) => {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return <code key={i} className="[overflow-wrap:anywhere] font-mono text-[0.95em]">{part.slice(1, -1)}</code>;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={i}>{part.slice(2, -2)}</strong>;
    return part;
  });
}
