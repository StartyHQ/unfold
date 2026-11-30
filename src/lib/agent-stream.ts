// An AI agent's turn, relayed from Agno to the browser as it happens: each Agno event (`event: X` /
// `data: {...}`) becomes one server-sent event the moment it arrives, with only what the page needs
// (text as it's written, each tool's name as it starts and finishes, the links of files a tool made, then
// how the turn ended), never Agno's internals (prompts, tool arguments or results). The browser reads it
// with readChatStream. Kept free of server-only imports so it can be tested alone.

import { filesOf, withFiles, type ChatFile } from '@/lib/chat-files';

export type ChatStep = { name: string; done: boolean };

export type ChatStreamEvent =
  | { type: 'run'; runId: string } // the turn's id, once: Stop ends it by this, since closing no longer does
  | { type: 'text'; delta: string }
  | { type: 'tool'; name: string; status: 'started' | 'completed' | 'failed' }
  | { type: 'files'; files: ChatFile[] }
  | { type: 'done'; reply: string }
  | { type: 'approval'; approval: unknown }
  | { type: 'connect'; connect: unknown }
  | { type: 'error'; message: string };

// One tool call as Agno reports it, live (ToolCallCompleted) or stored with the chat.
export type AgnoTool = {
  tool_name?: unknown;
  tool_call_error?: unknown;
  result?: unknown;
};

type AgnoEvent = {
  run_id?: string;
  content?: unknown;
  tools?: unknown[];
  tool?: AgnoTool;
};

export type RelayOptions = {
  runId?: string; // a continued or resumed run's id (its events may not repeat it)
  failed: string; // what the person reads when the turn fails
  approvalOf: (event: AgnoEvent & { status: string }) => unknown; // a paused run → what to approve
  connectOf: (tool: unknown) => unknown; // a finished tool call → an account to connect, if it asked
  onCompleted?: (files: ChatFile[]) => Promise<void>;
};

export const SSE_HEADERS = {
  'Content-Type': 'text/event-stream; charset=utf-8',
  // Nothing on the way may hold it back or rewrite it: proxies and CDNs pass event streams through.
  'Cache-Control': 'no-cache, no-transform',
  'X-Accel-Buffering': 'no',
};

export function relayAgentStream(
  source: ReadableStream<Uint8Array>,
  options: RelayOptions
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  const reader = source.getReader();
  let buffer = '';
  let reply = '';
  let ended = false;
  let open = true;
  let announced = false;
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (event: ChatStreamEvent) => {
        if (!open) return;
        controller.enqueue(
          encoder.encode(
            `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`
          )
        );
      };
      // The first bytes at once, so nothing between here and the browser waits for more.
      controller.enqueue(encoder.encode(': stream open\n\n'));
      const announce = (runId: unknown) => {
        if (announced || typeof runId !== 'string' || !runId) return;
        announced = true;
        emit({ type: 'run', runId });
      };
      announce(options.runId);
      let completion: Promise<void> | undefined;
      let finishedFiles: ChatFile[] = [];
      const handle = (block: string) => {
        const name = /^event: *(.+)$/m.exec(block)?.[1]?.trim();
        const data = /^data: *(.+)$/m.exec(block)?.[1];
        if (!name || !data || ended) return;
        const event = JSON.parse(data) as AgnoEvent;
        announce(event.run_id);
        const tool =
          typeof event.tool?.tool_name === 'string' ? event.tool.tool_name : '';
        if (name === 'RunContent' && typeof event.content === 'string') {
          if (!event.content) return;
          reply += event.content;
          emit({ type: 'text', delta: event.content });
        } else if (name === 'ToolCallStarted' && tool) {
          emit({ type: 'tool', name: tool, status: 'started' });
        } else if (name === 'ToolCallCompleted' && event.tool) {
          // Agno sends this for a call that failed or asked for an account too: the page drops its step.
          const connect = options.connectOf(event.tool);
          if (connect) emit({ type: 'connect', connect });
          const { failed, files } = toolOutcome(event.tool, connect);
          if (files.length) {
            finishedFiles = withFiles(finishedFiles, files);
            emit({ type: 'files', files });
          }
          if (tool)
            emit({
              type: 'tool',
              name: tool,
              status: failed ? 'failed' : 'completed',
            });
        } else if (name === 'RunPaused') {
          const approval = options.approvalOf({
            ...event,
            run_id: event.run_id ?? options.runId,
            status: 'PAUSED',
          });
          if (approval) emit({ type: 'approval', approval });
          ended = true;
        } else if (name === 'RunCompleted') {
          const full = typeof event.content === 'string' ? event.content : '';
          const tools = Array.isArray(event.tools)
            ? event.tools.filter(
                (item): item is AgnoTool =>
                  Boolean(item) && typeof item === 'object'
              )
            : [];
          const { files } = workOf(tools, options.connectOf);
          if (files.length) {
            finishedFiles = withFiles(finishedFiles, files);
            emit({ type: 'files', files });
          }
          emit({ type: 'done', reply: full || reply });
          ended = true;
          completion = options.onCompleted?.(finishedFiles);
        } else if (name === 'RunCancelled') {
          // Stopped (here or in another tab): what it wrote stays, like a reply that ended.
          emit({ type: 'done', reply });
          ended = true;
        } else if (name === 'RunError') {
          emit({ type: 'error', message: options.failed });
          ended = true;
        }
      };
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          blocks.forEach(handle);
        }
        if (!open) return; // stopped: what's left is half an event
        if (buffer) handle(buffer);
        if (!ended) emit({ type: 'done', reply });
      } catch (error) {
        console.error('agent stream failed', error);
        emit({ type: 'error', message: options.failed });
      } finally {
        await completion?.catch(() => undefined);
        if (open) controller.close();
      }
    },
    // The person pressed Stop (or left): stop reading Agno's stream too.
    cancel(reason) {
      open = false;
      return reader.cancel(reason);
    },
  });
}

/** A finished tool call: failed (it erred, or `connect` says it asked for an account), else the files it made. */
export function toolOutcome(tool: AgnoTool, connect: unknown) {
  const name = typeof tool.tool_name === 'string' ? tool.tool_name : '';
  const failed = Boolean(connect || tool.tool_call_error);
  return { name, failed, files: failed ? [] : filesOf(tool.result, name) };
}

/** A stored turn's finished tool calls, as the live turn ended up showing them: its done steps and its files. */
export function workOf(
  tools: AgnoTool[],
  connectOf: RelayOptions['connectOf']
): { steps: ChatStep[]; files: ChatFile[] } {
  const steps: ChatStep[] = [];
  let files: ChatFile[] = [];
  for (const tool of tools) {
    const { name, failed, files: made } = toolOutcome(tool, connectOf(tool));
    if (failed) continue;
    if (name) steps.push({ name, done: true });
    files = withFiles(files, made);
  }
  return { steps, files };
}

/** The browser's side: each event of a relayed turn, as it arrives. */
export async function readChatStream(
  response: Response,
  onEvent: (event: ChatStreamEvent) => void
): Promise<void> {
  if (!response.body) throw new Error('no stream');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const handle = (block: string) => {
    const data = block
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (data) onEvent(JSON.parse(data) as ChatStreamEvent);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() ?? '';
    blocks.forEach(handle);
  }
  if (buffer.trim()) handle(buffer);
}
