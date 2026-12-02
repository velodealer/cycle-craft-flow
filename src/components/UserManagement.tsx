import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useToast } from '@/hooks/use-toast';
import { Search, Users, Pencil, Loader2 } from 'lucide-react';
import AddUserDialog from './AddUserDialog';
import EditUserDialog from './EditUserDialog';
import { STAFF_ROLES, roleLabel } from '@/lib/staffRoles';
import { staffRequest, type StaffPerson } from '@/lib/staffAdmin';

const lastSeen = (iso: string | null) => {
  if (!iso) return 'Never signed in';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (days <= 0) return 'Signed in today';
  if (days === 1) return 'Signed in yesterday';
  return `Signed in ${days} days ago`;
};

export default function UserManagement() {
  const { toast } = useToast();
  const [people, setPeople] = useState<StaffPerson[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [editing, setEditing] = useState<StaffPerson | null>(null);

  const load = async () => {
    try {
      const res = await staffRequest<{ people: StaffPerson[]; me: string }>({ action: 'list' });
      setPeople(res.people.sort((a, b) => a.name.localeCompare(b.name)));
      setMe(res.me);
    } catch (e) {
      toast({ title: "Couldn't load staff", description: e instanceof Error ? e.message : 'Please try again.', variant: 'destructive' });
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return people.filter((p) =>
      (roleFilter === 'all' || p.roles.includes(roleFilter)) &&
      (!q || p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q) || p.roles.some((r) => roleLabel(r).toLowerCase().includes(q))));
  }, [people, search, roleFilter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    people.forEach((p) => p.roles.forEach((r) => { c[r] = (c[r] ?? 0) + 1; }));
    return c;
  }, [people]);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" />User Management</CardTitle>
            <CardDescription>Add staff, change their email, give them one or more roles, or remove them.</CardDescription>
          </div>
          <AddUserDialog onUserAdded={load} />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 text-sm">
          <Badge variant="secondary">{people.length} staff</Badge>
          {STAFF_ROLES.filter((r) => counts[r.value]).map((r) => (
            <Badge key={r.value} variant="outline">{r.label}: {counts[r.value]}</Badge>
          ))}
          {people.some((p) => !p.active) && <Badge variant="destructive">{people.filter((p) => !p.active).length} disabled</Badge>}
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Search staff" placeholder="Search by name, email or role" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
          </div>
          <Select value={roleFilter} onValueChange={setRoleFilter}>
            <SelectTrigger className="sm:w-48" aria-label="Filter by role"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All roles</SelectItem>
              {STAFF_ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {shown.map((p) => (
              <li key={p.id} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <Avatar className="h-9 w-9 shrink-0">
                    <AvatarFallback className="text-xs">{p.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="font-medium flex items-center gap-2 flex-wrap">
                      {p.name}
                      {p.id === me && <span className="text-xs text-muted-foreground">(you)</span>}
                      {!p.active && <Badge variant="destructive" className="text-[10px]">Disabled</Badge>}
                    </div>
                    <div className="text-sm text-muted-foreground truncate">{p.email}</div>
                    <div className="text-xs text-muted-foreground">{lastSeen(p.last_sign_in_at)}</div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 sm:justify-end sm:max-w-[45%]">
                  {p.roles.map((r) => <Badge key={r} variant={r === 'owner' || r === 'admin' ? 'default' : 'secondary'}>{roleLabel(r)}</Badge>)}
                </div>
                <Button variant="outline" size="sm" onClick={() => setEditing(p)} aria-label={`Edit ${p.name}`}>
                  <Pencil className="h-4 w-4 mr-1" />Edit
                </Button>
              </li>
            ))}
            {shown.length === 0 && <li className="p-6 text-center text-muted-foreground">No staff match.</li>}
          </ul>
        )}
      </CardContent>
      <EditUserDialog user={editing} isMe={editing?.id === me} onClose={() => setEditing(null)} onUserUpdated={load} />
    </Card>
  );
}
