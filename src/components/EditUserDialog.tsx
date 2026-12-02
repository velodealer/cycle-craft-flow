import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, KeyRound, Trash2 } from 'lucide-react';
import RoleCheckboxes from './RoleCheckboxes';
import { staffRequest, type StaffPerson } from '@/lib/staffAdmin';

interface Props {
  user: StaffPerson | null;
  isMe: boolean;
  onClose: () => void;
  onUserUpdated: () => void;
}

export default function EditUserDialog({ user, isMe, onClose, onUserUpdated }: Props) {
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [roles, setRoles] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [typedName, setTypedName] = useState('');

  useEffect(() => {
    if (user) { setName(user.name); setEmail(user.email); setRoles(user.roles); setTypedName(''); }
  }, [user]);

  if (!user) return null;
  const emailChanged = email.trim().toLowerCase() !== user.email.toLowerCase();

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch (e) {
      toast({ title: "Couldn't save", description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });
    } finally { setBusy(null); }
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (roles.length === 0) { toast({ title: 'Pick at least one role', variant: 'destructive' }); return; }
    run('save', async () => {
      await staffRequest({ action: 'update', profile_id: user.id, name: name.trim(), email: email.trim(), roles });
      toast({ title: 'Saved', description: emailChanged ? `${name} now signs in with ${email.trim()}.` : `${name}'s details were updated.` });
      onUserUpdated(); onClose();
    });
  };

  const toggleActive = (active: boolean) => run('active', async () => {
    await staffRequest({ action: 'set_active', profile_id: user.id, active });
    toast({ title: active ? 'Account enabled' : 'Account disabled', description: active ? `${user.name} can sign in again.` : `${user.name} can no longer sign in.` });
    onUserUpdated(); onClose();
  });

  const sendReset = () => run('reset', async () => {
    const origin = window.location.hostname === 'localhost' ? 'https://id-preview--ccc5c487-99e6-4e3f-8a56-0755e4113f30.lovable.app' : window.location.origin;
    const { error } = await supabase.functions.invoke('send-password-reset', { body: { email: user.email, origin } });
    if (error) throw error;
    toast({ title: 'Password reset sent', description: `An email was sent to ${user.email}.` });
  });

  const remove = () => run('remove', async () => {
    await staffRequest({ action: 'remove', profile_id: user.id });
    toast({ title: 'Staff member removed', description: `${user.name} can no longer sign in. Their past work is kept.` });
    setConfirmRemove(false); onUserUpdated(); onClose();
  });

  return (
    <>
      <Dialog open={!!user} onOpenChange={(o) => { if (!o) onClose(); }}>
        <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit {user.name}</DialogTitle>
            <DialogDescription>Change their details, roles or access.</DialogDescription>
          </DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Full name</Label>
              <Input id="edit-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-email">Email address</Label>
              <Input id="edit-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255} />
              {emailChanged && <p className="text-xs text-muted-foreground">They'll sign in with the new email straight away. Their password stays the same.</p>}
            </div>
            <div className="space-y-2">
              <Label>Roles</Label>
              <p className="text-xs text-muted-foreground">Tick every job they do. They get access for each role ticked.</p>
              <RoleCheckboxes idPrefix="edit-role" value={roles} onChange={setRoles} />
            </div>
            <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
              <div>
                <Label htmlFor="edit-active">Can sign in</Label>
                <p className="text-xs text-muted-foreground">Turn off to pause their access without removing them.</p>
              </div>
              <Switch id="edit-active" checked={user.active} disabled={isMe || busy !== null} onCheckedChange={toggleActive} />
            </div>
            <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" onClick={sendReset} disabled={busy !== null}>
                  {busy === 'reset' ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <KeyRound className="h-4 w-4 mr-1" />}Send password reset
                </Button>
                {!isMe && (
                  <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => setConfirmRemove(true)} disabled={busy !== null}>
                    <Trash2 className="h-4 w-4 mr-1" />Remove
                  </Button>
                )}
              </div>
              <Button type="submit" disabled={busy !== null}>
                {busy === 'save' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Save changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {user.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              They'll be signed out and can't sign in again. Their past work (bike history, staff hours, jobs) is kept. Type their name to confirm.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input aria-label="Type their name to confirm" value={typedName} onChange={(e) => setTypedName(e.target.value)} placeholder={user.name} />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={typedName.trim().toLowerCase() !== user.name.trim().toLowerCase() || busy !== null}
              onClick={(e) => { e.preventDefault(); remove(); }}
            >
              {busy === 'remove' && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}Remove staff member
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
