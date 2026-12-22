import { useQuery } from '@tanstack/react-query';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { deckThemes } from '@/lib/deck';
import { deckSourcesQuery } from '@/lib/decks.functions';

export function DeckSelect<T extends string>({
  label,
  value,
  choices,
  onChange,
  disabled,
}: {
  label: string;
  value: T;
  choices: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      items={choices}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next);
      }}
      disabled={disabled}
    >
      <SelectTrigger aria-label={label} size="sm" className="max-w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {choices.map((choice) => (
          <SelectItem key={choice.value} value={choice.value}>
            {choice.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function DeckLookPicker({
  viewerId,
  value,
  onChange,
  disabled,
  defaultLabel,
  autoLabel,
}: {
  viewerId: string;
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  defaultLabel?: string;
  autoLabel?: string;
}) {
  const { data } = useQuery(deckSourcesQuery(viewerId));
  const options = [
    { value: 'auto', label: autoLabel ?? 'Match the brief' },
    { value: 'default', label: defaultLabel ?? 'Default look' },
    ...deckThemes.map(({ id, label }) => ({ value: id, label })),
    ...(data ?? []).map(({ chat, title }) => ({
      value: `design:${chat}`,
      label: `From ${title}`,
    })),
  ];
  if (!options.some((option) => option.value === value))
    options.push({ value, label: defaultLabel ?? 'From saved design' });
  return (
    <DeckSelect
      label="Presentation look"
      value={value}
      choices={options}
      onChange={onChange}
      disabled={disabled}
    />
  );
}
