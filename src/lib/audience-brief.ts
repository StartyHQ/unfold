export const stages = [
  {
    label: 'Audience',
    title: 'Who are you designing for?',
    description: 'Start with one group and what they’re trying to get done.',
    fields: [
      {
        id: 'audience',
        label: 'Primary audience',
        hint: 'Name a specific group by what they do or need.',
        placeholder: 'Who needs this experience?',
      },
      {
        id: 'goal',
        label: 'Audience goal',
        hint: 'Describe the outcome in their words, not your feature list.',
        placeholder: 'What are they trying to accomplish?',
      },
    ],
  },
  {
    label: 'Context',
    title: 'What shapes their experience?',
    description: 'Describe the moment of use and where it gets difficult.',
    fields: [
      {
        id: 'context',
        label: 'Moment of use',
        hint: 'Think about the trigger, device, setting, or time available.',
        placeholder: 'When and where does the need arise?',
      },
      {
        id: 'friction',
        label: 'Biggest barrier',
        hint: 'Use an observation if you have one. Label guesses as assumptions.',
        placeholder: 'What could stop them from reaching their goal?',
      },
    ],
  },
  {
    label: 'Direction',
    title: 'What will you design differently?',
    description: 'Make one decision and define how you’ll test it.',
    fields: [
      {
        id: 'decision',
        label: 'Design priority',
        hint: 'Make a concrete choice that addresses the barrier you named.',
        placeholder: 'What should the design prioritize?',
      },
      {
        id: 'test',
        label: 'Success signal',
        hint: 'Name something you can observe when someone tries your design.',
        placeholder: 'What will tell you the decision is working?',
      },
    ],
  },
] as const;

export type FieldId = (typeof stages)[number]['fields'][number]['id'];
export type Brief = Record<FieldId, string> & { title: string };

export const emptyBrief: Brief = {
  title: '',
  audience: '',
  goal: '',
  context: '',
  friction: '',
  decision: '',
  test: '',
};

export const fieldLimit = 600;
export const titleLimit = 80;
export const totalFields = stages.reduce(
  (sum, stage) => sum + stage.fields.length,
  0
);

export function completedFields(brief: Brief) {
  return stages.reduce(
    (sum, stage) =>
      sum + stage.fields.filter(({ id }) => brief[id].trim()).length,
    0
  );
}

export function briefAsText(brief: Brief) {
  return [
    brief.title.trim() || 'Untitled audience brief',
    ...stages.map((stage) =>
      [
        stage.label,
        ...stage.fields.map(
          ({ id, label }) =>
            `${label}: ${brief[id].trim() || 'Not yet defined'}`
        ),
      ].join('\n')
    ),
  ].join('\n\n');
}

export function briefFileName(title: string) {
  return `${
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 60) || 'audience-brief'
  }.txt`;
}
