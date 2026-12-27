import { useState } from 'react';

import { Button, Card, Chips, Field, Notice, Pending, Screen, T, confirm } from '@/components/ui';
import { backend } from '@/data';
import { GROUP_IDS, type Role, type TeamMember } from '@/data/types';
import { useI18n } from '@/i18n';
import { useAction, useLoad } from '@/lib/useLoad';
import { useSession } from '@/session';

const ROLES: Role[] = ['educator', 'admin'];
const toggled = <V,>(list: V[], v: V) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function TeamAccess() {
  const { s } = useI18n();
  const { data, error, reload } = useLoad(backend.team);
  const [email, setEmail] = useState('');
  return (
    <Screen>
      <T>{s.admin.teamIntro}</T>
      {data === null || error ? <Pending error={error} onRetry={reload} />
        : data.map((m) => <MemberCard key={m.person.id + m.roles.join() + m.groups.join()} member={m} reload={reload} />)}
      <Card>
        <Field label={s.admin.teamEmail} value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} />
        <Access roles={['educator']} groups={[]} save={async (roles, groups) => {
          await backend.setTeamMember(email.trim().toLowerCase(), { educator: roles.includes('educator'), admin: roles.includes('admin') }, groups);
          setEmail('');
          await reload();
        }} label={s.admin.addTeam} disabled={!email.trim()} />
      </Card>
    </Screen>
  );
}

function MemberCard({ member, reload }: { member: TeamMember; reload: () => Promise<void> }) {
  const { s } = useI18n();
  const { refresh } = useSession();
  const { busy, error, run } = useAction();
  const { person } = member;
  const update = async (roles: Role[], groups: string[]) => {
    await backend.setTeamMember(person.email, { educator: roles.includes('educator'), admin: roles.includes('admin') }, groups);
    await Promise.all([reload(), refresh()]);
  };
  return (
    <Card>
      <T kind="heading">{person.first_name} {person.last_name}</T>
      <T kind="small">{person.email}</T>
      <Access roles={member.roles} groups={member.groups} save={update} label={s.common.save} onlyIfChanged />
      <Button kind="danger" title={s.admin.removeTeam} busy={busy} onPress={() => run(async () => {
        if (await confirm(s.admin.removeTeamConfirm, s.admin.removeTeam, s.common.cancel)) await update([], []);
      })} />
      {error ? <Notice tone="error" text={error} /> : null}
    </Card>
  );
}

function Access({ roles: initialRoles, groups: initialGroups, save, label, disabled = false, onlyIfChanged = false }: {
  roles: Role[]; groups: string[]; save: (roles: Role[], groups: string[]) => Promise<void>; label: string; disabled?: boolean; onlyIfChanged?: boolean;
}) {
  const { s } = useI18n();
  const [roles, setRoles] = useState(initialRoles);
  const [groups, setGroups] = useState(initialGroups);
  const { busy, error, run } = useAction();
  const same = [...roles].sort().join() === [...initialRoles].sort().join() && [...groups].sort().join() === [...initialGroups].sort().join();
  return (
    <>
      <Chips<Role> label={s.admin.role} value={roles} options={ROLES.map((r) => ({ value: r, label: s.admin.roles[r] }))} onChange={(r) => setRoles(toggled(roles, r))} />
      <Chips<string> label={s.admin.group} value={groups} options={GROUP_IDS.map((g) => ({ value: g, label: s.groups[g]! }))} onChange={(g) => setGroups(toggled(groups, g))} />
      {error ? <Notice tone="error" text={error} /> : null}
      {onlyIfChanged && same ? null : <Button title={label} busy={busy} disabled={disabled || roles.length === 0} onPress={() => run(() => save(roles, groups))} />}
    </>
  );
}
