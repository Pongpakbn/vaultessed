'use client';
// Manage the profile from inside a project: the display name and the cat avatar, saved in the Workspace account so they
// change in every project. The password is not here on purpose: it is changed on the Workspace (a link), so it is never
// typed on a project page. The project passes `onSave` (saveProfile from @pongpakbn/auth/browser).
// It reads its strings with `lang` directly instead of a provider, so it never touches the project's <html lang>.
import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Field, Input, Modal, ModalBody, ModalClose, ModalContent, ModalDescription, ModalFooter, ModalHeader, ModalTitle } from '@/ds/ui';
import { ExternalLinkIcon } from '@/ds/icons';
import type { AuthLang } from '@pongpakbn/auth/core';
import { validateDisplayName } from '@pongpakbn/auth/core';
import { translate } from './messages';
import type { AccountAvatar } from './avatar-grid';
import { focusField } from './focus-field';
import { AvatarGrid } from './avatar-grid';

export interface ProfileDialogProps {
  open: boolean;
  onOpenChange(open: boolean): void;
  /** The signed-in person, as the project knows them. */
  user: { displayName?: string; username?: string; avatar?: string };
  avatars: readonly AccountAvatar[];
  lang?: AuthLang;
  /** Only the fields that changed are passed. Resolve true when saved. */
  onSave(changes: { displayName?: string; avatar?: string }): Promise<boolean>;
  /** The Workspace account page, where the password is changed. */
  accountHref: string;
}

const choiceOf = (avatar: string | undefined, avatars: readonly AccountAvatar[]) => (avatar && avatars.some((item) => item.id === avatar) ? avatar : '');

export function ProfileDialog({ open, onOpenChange, user, avatars, lang = 'en', onSave, accountHref }: ProfileDialogProps) {
  const t = (key: string) => translate(lang, key);
  const startName = user.displayName ?? user.username ?? '';
  const [name, setName] = useState(startName);
  const [choice, setChoice] = useState(choiceOf(user.avatar, avatars));
  const [nameError, setNameError] = useState<string | undefined>();
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  // The project opens this by setting `open`, which Radix does not report back, so start from what is saved
  // every time it opens, not only when Radix asks to.
  useEffect(() => {
    if (!open) return;
    setName(user.displayName ?? user.username ?? '');
    setChoice(choiceOf(user.avatar, avatars));
    setNameError(undefined);
    setFailed(false);
    // Only when it opens: edits in progress must survive a profile refresh behind the dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const changeOpen = (next: boolean) => {
    if (saving) return;
    onOpenChange(next);
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (saving) return;
    const invalid = validateDisplayName(name);
    setNameError(invalid ? t(invalid) : undefined);
    if (invalid) {
      focusField('profile-dialog-name');
      return;
    }
    const changes: { displayName?: string; avatar?: string } = {};
    if (name.trim() !== startName) changes.displayName = name.trim();
    if (choice && choice !== choiceOf(user.avatar, avatars)) changes.avatar = choice;
    if (Object.keys(changes).length === 0) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    setFailed(false);
    let ok = false;
    try {
      ok = await onSave(changes);
    } catch {
      ok = false;
    } finally {
      setSaving(false);
    }
    if (ok) onOpenChange(false);
    else setFailed(true);
  };

  return (
    <Modal open={open} onOpenChange={changeOpen}>
      <ModalContent size="lg" dismissible={!saving}>
        <form noValidate onSubmit={submit}>
          <ModalHeader>
            <ModalTitle>{t('auth.profileDialog.title')}</ModalTitle>
            <ModalDescription>{t('auth.profileDialog.description')}</ModalDescription>
          </ModalHeader>
          <ModalBody className="flex flex-col gap-stack-lg">
            {failed && <Alert tone="danger" title={t('auth.error.generic.title')} role="alert">{t('auth.profileDialog.failed')}</Alert>}
            <Field id="profile-dialog-name" label={t('auth.account.displayName.label')} error={nameError}>
              <Input id="profile-dialog-name" name="displayName" autoComplete="nickname" value={name} readOnly={saving} onChange={(event) => { setName(event.target.value); setNameError(undefined); setFailed(false); }} />
            </Field>
            <div className="flex flex-col gap-stack-xs">
              <p className="m-0 text-label-md text-text-primary">{t('auth.account.avatar.legend')}</p>
              <AvatarGrid legend={t('auth.account.avatar.legend')} avatars={avatars} value={choice} onValueChange={(value) => { setChoice(value); setFailed(false); }} disabled={saving} />
            </div>
            <div className="flex flex-col gap-stack-xs rounded-container-sm border border-border-subtle p-inset-md">
              <p className="m-0 text-label-md text-text-primary">{t('auth.profileDialog.password.title')}</p>
              <p className="m-0 text-body-sm text-text-secondary">{t('auth.profileDialog.password.body')}</p>
              <div>
                <Button asChild variant="secondary" size="sm">
                  <a href={accountHref} target="_blank" rel="noopener noreferrer">
                    {t('auth.profileDialog.password.open')} <ExternalLinkIcon size="sm" aria-hidden="true" />
                  </a>
                </Button>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <ModalClose asChild>
              <Button type="button" variant="secondary" disabled={saving}>{t('auth.profileDialog.cancel')}</Button>
            </ModalClose>
            <Button type="submit" variant="primary" loading={saving} loadingLabel={t('auth.profileDialog.saving')}>{t('auth.profileDialog.save')}</Button>
          </ModalFooter>
        </form>
      </ModalContent>
    </Modal>
  );
}
