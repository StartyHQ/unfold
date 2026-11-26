import { Button } from '@/components/ui/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from '@/components/ui/item';

// What the agent asks to do (the server's ApprovalRequest, as the page's server function returns it).
export type ApprovalView = {
  runId: string;
  actions: { id: string; tool: string; args: Record<string, unknown> }[];
};

// Shown where an AI agent stopped to ask before acting in the person's account ("Send this email?"):
// each action with what it will do, and Approve / Decline. `onAnswer` calls the page's server function
// that uses answerAgentApproval; its answer continues the chat (a reply, or another request).
export function ApprovePrompt({
  request,
  onAnswer,
  busy = false,
}: {
  request: ApprovalView;
  onAnswer: (approve: Record<string, boolean>) => void;
  busy?: boolean;
}) {
  const all = (yes: boolean) =>
    Object.fromEntries(request.actions.map((a) => [a.id, yes]));
  return (
    <ItemGroup>
      {request.actions.map((a) => (
        <Item key={a.id} variant="outline">
          <ItemContent>
            <ItemTitle>{actionName(a.tool)}</ItemTitle>
            <ItemDescription className="line-clamp-none whitespace-pre-wrap">
              {details(a.args)}
            </ItemDescription>
          </ItemContent>
        </Item>
      ))}
      <ItemActions className="justify-end">
        <Button
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => onAnswer(all(false))}
        >
          Decline
        </Button>
        <Button size="sm" loading={busy} onClick={() => onAnswer(all(true))}>
          Approve
        </Button>
      </ItemActions>
    </ItemGroup>
  );
}

// GMAIL_SEND_EMAIL -> "Gmail: send email"
function actionName(tool: string) {
  const [kit = '', ...rest] = tool.toLowerCase().split('_');
  const name = kit.charAt(0).toUpperCase() + kit.slice(1);
  return rest.length ? `${name}: ${rest.join(' ')}` : name;
}

// The arguments a person can judge by (who, what), each on its own line, long text cut.
function details(args: Record<string, unknown>) {
  return Object.entries(args)
    .filter(([, v]) => typeof v === 'string' || typeof v === 'number')
    .slice(0, 5)
    .map(([k, v]) => {
      const text = String(v);
      return `${k.replaceAll('_', ' ')}: ${text.length > 300 ? `${text.slice(0, 300)}…` : text}`;
    })
    .join('\n');
}
