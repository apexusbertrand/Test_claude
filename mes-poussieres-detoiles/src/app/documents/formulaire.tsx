import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';

import { DayField } from '@/components/MonthGrid';
import { Button, Card, Chips, Field, Notice, Pending, Screen, T, confirm } from '@/components/ui';
import { backend } from '@/data';
import { DOCUMENT_KINDS, GROUP_IDS, type Audience, type DocumentKind, type Localized, type PickedFile, type SchoolDocument } from '@/data/types';
import { useI18n } from '@/i18n';
import { dayKey } from '@/lib/dates';
import { pickFile } from '@/lib/files';
import { useAction, useLoad } from '@/lib/useLoad';

const LOCALES = ['fr', 'en'] as const;

export default function DocumentForm() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { s } = useI18n();
  const { data, loaded, error, reload } = useLoad(useCallback(
    async () => (id ? (await backend.documents()).find((d) => d.id === id) ?? null : null), [id]));
  return (
    <Screen>
      <Stack.Screen options={{ title: id ? s.documents.edit : s.documents.add }} />
      {!loaded || error ? <Pending error={error} onRetry={reload} /> : id && !data ? <Notice text={s.common.notFound} /> : <Form key={id ?? 'new'} document={data} />}
    </Screen>
  );
}

function Form({ document }: { document: SchoolDocument | null }) {
  const { s } = useI18n();
  const router = useRouter();
  const [kind, setKind] = useState<DocumentKind>(document?.kind ?? 'newsletter');
  const [title, setTitle] = useState<Localized>(document?.title ?? {});
  const [links, setLinks] = useState<Localized>(document?.links ?? {});
  const [files, setFiles] = useState<Localized>(document?.files ?? {});
  const [picked, setPicked] = useState<Record<string, PickedFile>>({});
  const [audience, setAudience] = useState<Audience>(document?.audience ?? 'families');
  const [group, setGroup] = useState<string | null>(document?.group_id ?? null);
  const [date, setDate] = useState(document?.published_on ?? dayKey(new Date()));
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();

  // Un journal n'est jamais public (JRN-04). La base refuse aussi.
  const audiences = (['families', 'group', 'team', 'public'] as const).filter((a) => a !== 'public' || kind !== 'newsletter');
  const clean = Object.fromEntries(Object.entries(links).map(([l, v]) => [l, v?.trim()]).filter(([, v]) => v)) as Localized;
  const badLink = (l: string) => (clean[l] && !/^https:\/\/\S+\.\S+/.test(clean[l]) ? s.documents.badLink : null);
  const hasSource = Object.keys(clean).length + Object.values(files).filter(Boolean).length + Object.keys(picked).length > 0;
  const valid = title.fr?.trim() && hasSource && !LOCALES.some(badLink) && (audience !== 'group' || group);

  const save = () => {
    setTried(true);
    if (!valid) return;
    void run(async () => {
      const names: Localized = { fr: title.fr!.trim() };
      if (title.en?.trim()) names.en = title.en.trim();
      const kept = Object.fromEntries(Object.entries(files).filter(([, v]) => v)) as Localized;
      await backend.saveDocument({
        kind, title: names, links: clean, files: kept, audience, group_id: audience === 'group' ? group : null, published_on: date,
      }, picked, document?.id);
      router.back();
    });
  };
  const pick = (l: string) => run(async () => {
    const file = await pickFile(['application/pdf']);
    if (file) setPicked({ ...picked, [l]: file });
  });
  const removeFile = (l: string) => {
    const { [l]: _, ...rest } = picked;
    setPicked(rest);
    setFiles({ ...files, [l]: undefined });
  };
  const remove = () => run(async () => {
    if (!(await confirm(s.documents.deleteConfirm, s.documents.delete, s.common.cancel))) return;
    await backend.deleteDocument(document!);
    router.back();
  });

  return (
    <>
      <Chips<DocumentKind>
        label={s.documents.kind} value={kind} options={DOCUMENT_KINDS.map((k) => ({ value: k, label: s.documents.kinds[k] }))}
        onChange={(k) => { setKind(k); if (k === 'newsletter' && audience === 'public') setAudience('families'); }}
      />
      <Field label={s.eventForm.titleFr} value={title.fr ?? ''} onChangeText={(fr) => setTitle({ ...title, fr })} maxLength={120} error={tried && !title.fr?.trim() ? s.common.required : null} />
      <Field label={`${s.eventForm.titleEn} (${s.common.optional})`} value={title.en ?? ''} onChangeText={(en) => setTitle({ ...title, en })} maxLength={120} />

      <T kind="small">{s.documents.sourceHelp}</T>
      <Notice text={s.documents.privacy} />
      {LOCALES.map((l) => (
        <Card key={l}>
          <T kind="heading">{s.documents.source[l]}</T>
          <Field
            label={s.documents.link} value={links[l] ?? ''} onChangeText={(v) => setLinks({ ...links, [l]: v })} placeholder="https://"
            inputMode="url" autoCapitalize="none" autoCorrect={false} error={badLink(l)}
          />
          {picked[l] ? <T kind="small">{s.documents.picked(picked[l].name)}</T> : files[l] ? <T kind="small">{s.documents.hasFile}</T> : null}
          <Button kind="secondary" icon="document-attach-outline" title={s.documents.pick} onPress={() => pick(l)} />
          {picked[l] || files[l] ? <Button kind="plain" title={s.documents.removeFile} onPress={() => removeFile(l)} /> : null}
        </Card>
      ))}
      {tried && !hasSource ? <Notice tone="error" text={s.documents.sourceRequired} /> : null}

      <Chips<Audience> label={s.eventForm.audience} value={audience} onChange={setAudience} options={audiences.map((a) => ({ value: a, label: s.event.audience[a] }))} />
      {kind === 'newsletter' ? <T kind="small">{s.documents.newsletterPrivate}</T> : null}
      {audience === 'public' ? <Notice text={s.documents.publicWarning} /> : null}
      {audience === 'group' ? <Chips label={s.eventForm.group} value={group} onChange={setGroup} options={GROUP_IDS.map((g) => ({ value: g, label: s.groups[g]! }))} /> : null}
      {tried && audience === 'group' && !group ? <Notice tone="error" text={s.eventForm.groupRequired} /> : null}
      <DayField label={s.documents.date} value={date} onChange={setDate} />

      {error ? <Notice tone="error" text={error} /> : null}
      <Button title={document ? s.documents.save : s.documents.publish} busy={busy} onPress={save} />
      {document ? <Button kind="danger" title={s.documents.delete} busy={busy} onPress={remove} /> : null}
    </>
  );
}
