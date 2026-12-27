import { useState } from 'react';

import { Button, Card, Notice, Screen, T } from '@/components/ui';
import { backend } from '@/data';
import { useI18n } from '@/i18n';
import { dayKey } from '@/lib/dates';
import { decodeText, familiesTemplate, readFamilies, writeFamilies, type ImportIssue, type ImportResult } from '@/lib/familiesCsv';
import { pickFile, shareCsv } from '@/lib/files';
import { useAction } from '@/lib/useLoad';

export default function ImportExport() {
  const { s } = useI18n();
  const [file, setFile] = useState<ImportResult | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const { busy, error, run } = useAction();

  const choose = () => run(async () => {
    const picked = await pickFile(['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain']);
    if (!picked) return;
    setReport(null);
    setFile(readFamilies(decodeText(await picked.bytes())));
  });
  const save = () => run(async () => {
    const done = await backend.importFamilies(file!.rows);
    setReport(s.admin.importDone(done.children_created, done.links_created, done.invitations_created));
    setFile(null);
  });
  const blocking = file?.issues.filter((i) => i.blocking) ?? [];
  const issues = (title: string, list: ImportIssue[]) => (list.length === 0 ? null : (
    <>
      <T kind="strong">{title}</T>
      {list.map((i, n) => <T key={n} kind="small">{s.admin.line(i.line)} : {s.admin.issue[i.code]}{i.value ? ` (${i.value})` : ''}</T>)}
    </>
  ));
  return (
    <Screen>
      <Card>
        <T kind="heading">Import</T>
        <T>{s.admin.importText}</T>
        <Button kind="plain" icon="download-outline" title={s.admin.template} onPress={() => run(() => shareCsv('modele-familles.csv', familiesTemplate()))} />
        <Button kind="secondary" icon="document-outline" title={s.admin.choose} busy={busy} onPress={choose} />
        {file ? (
          <>
            {issues(s.admin.issues, blocking)}
            {issues(s.admin.warnings, file.issues.filter((i) => !i.blocking))}
            {blocking.length === 0 && file.rows.length === 0 ? <Notice text={s.admin.noRow} /> : null}
            {blocking.length === 0 && file.rows.length > 0 ? <Button title={s.admin.importNow(file.rows.length)} busy={busy} onPress={save} /> : null}
          </>
        ) : null}
        {report ? <Notice text={report} /> : null}
      </Card>
      <Card>
        <T kind="heading">Export</T>
        <T>{s.admin.exportText}</T>
        <Notice text={s.admin.exportWarning} />
        <Button kind="secondary" icon="download-outline" title={s.admin.export} busy={busy} onPress={() => run(async () => {
          await shareCsv(`familles-${dayKey(new Date())}.csv`, writeFamilies(await backend.exportFamilies()));
        })} />
      </Card>
      {error ? <Notice tone="error" text={error} /> : null}
    </Screen>
  );
}
