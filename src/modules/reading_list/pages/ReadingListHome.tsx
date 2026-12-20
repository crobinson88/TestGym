import { useNavigate } from "react-router-dom";
import { BookOpen, Check, ExternalLink, Mail, Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ListCard } from "@/components/ui/ListRow";
import { IconButton, PageHeader } from "@/components/ui/PageHeader";
import { cn } from "@/lib/utils";
import { syncEngine } from "@/lib/sync";
import { useReadingItems } from "../hooks";
import type { LocalReadingItem } from "@/lib/db";

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export default function ReadingListHome() {
  const items = useReadingItems();
  const navigate = useNavigate();

  if (items === undefined) {
    return <div className="p-6 text-center text-muted">Loading…</div>;
  }

  const unread = items.filter((i) => !i.is_read);
  const read = items.filter((i) => i.is_read);

  return (
    <div className="pb-24">
      <PageHeader
        title="Reading"
        subtitle={items.length > 0 ? `${unread.length} to read · ${read.length} read` : undefined}
        actions={
          <>
            <IconButton label="Email this week's reads" onClick={() => navigate("/reading/email")}>
              <Mail className="h-5 w-5" />
            </IconButton>
            <Button size="sm" onClick={() => navigate("/reading/add")}>
              <Plus className="mr-1 h-4 w-4" /> Add
            </Button>
          </>
        }
      />
      <div className="space-y-5 px-4">

      {items.length === 0 && (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-8 text-center text-muted">
          <BookOpen className="mx-auto mb-3 h-8 w-8 text-accent" />
          Nothing saved yet. Paste a link to an article or podcast you want to get to.
        </div>
      )}

      {unread.length > 0 && (
        <ListCard title="To read">
          {unread.map((item) => (
            <ItemCard key={item.id} item={item} onEdit={() => navigate(`/reading/add/${item.id}`)} />
          ))}
        </ListCard>
      )}

      {read.length > 0 && (
        <ListCard title="Read">
          {read.map((item) => (
            <ItemCard key={item.id} item={item} onEdit={() => navigate(`/reading/add/${item.id}`)} />
          ))}
        </ListCard>
      )}
      </div>
    </div>
  );
}

function ItemCard({ item, onEdit }: { item: LocalReadingItem; onEdit: () => void }) {
  const host = hostOf(item.url);

  async function toggleRead() {
    await syncEngine.mutations.updateReadingItem(item.id, { is_read: !item.is_read });
  }

  return (
    <div className={cn("flex gap-3 px-4 py-3", item.is_read && "opacity-60")}>
      <button
        onClick={toggleRead}
        aria-label={item.is_read ? "Mark as unread" : "Mark as read"}
        aria-pressed={item.is_read}
        className={cn(
          "-my-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition active:scale-95",
          item.is_read
            ? "border-success bg-success/15 text-success"
            : "border-line text-muted hover:border-accent hover:text-accent",
        )}
      >
        <Check className="h-5 w-5" />
      </button>

      <a
        href={item.url}
        target="_blank"
        rel="noreferrer"
        className="min-w-0 flex-1 active:opacity-70"
      >
        <div
          className={cn(
            "flex items-center gap-1.5 font-semibold text-text",
            item.is_read && "line-through",
          )}
        >
          <span className="break-words">{item.title}</span>
          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted" />
        </div>
        {item.description && (
          <p className="mt-1 text-sm text-muted">{item.description}</p>
        )}
        {host && <p className="mt-1 truncate text-xs text-muted">{host}</p>}
      </a>

      <button
        onClick={onEdit}
        aria-label="Edit"
        className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center self-start rounded-xl text-muted hover:bg-surface2 hover:text-text"
      >
        <Pencil className="h-4 w-4" />
      </button>
    </div>
  );
}
