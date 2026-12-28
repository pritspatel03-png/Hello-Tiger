import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { EmptyState } from '@/empty/EmptyState';
import { api } from '@/lib/api';
import { useShow, usePerson, type Photo } from '@/lib/data';
import { pickPhoto, small, uploadPhoto } from '@/lib/files';
import { useMe } from '@/lib/me';
import { PrivatePhoto } from '@/lib/Private';
import { useStep } from '@/lib/step';
import { supabase } from '@/lib/supabase';
import { Button, c, Err, font, Gold, Icon, P, Page, Skeleton, Title } from '@/lib/ui';

/** One photo space: shows the photo, or a plus. Tap to add or change, hold the small button to remove. */
export function useMyPhotos(uid: string, say: (t: string) => void) {
  const q = usePerson(uid), cache = useQueryClient(), [busy, setBusy] = useState(0), photos = q.data?.photos ?? [];
  const again = () => cache.refetchQueries({ queryKey: ['person', uid] });
  // the hourly job would find these too. This just frees the space now
  const drop = async (p: Photo) => { await supabase.storage.from('photos').remove([p.path, small(p.path)]); await supabase.storage.from('blurs').remove([p.blur_path]); };
  const add = async (slot: number) => {
    say('');
    try {
      const uri = await pickPhoto();
      if (!uri) return;
      setBusy(slot);
      const old = photos.find((p) => p.slot === slot), { error } = await supabase.from('photos').upsert({ user_id: uid, slot, ...(await uploadPhoto(uid, uri)) });
      if (error) throw error;
      if (old) await drop(old);
      // our server looks at it now. If that fails the photo just waits, hidden, for a person
      const { removed } = await api<{ removed: number[] }>('photo', {}).catch(() => ({ removed: [] as number[] }));
      await again();
      if (removed.includes(slot)) say('That photo looks like it shows nudity, so we took it down. Pick another one.');
    } catch { say('That photo didn’t upload. Try another.'); } finally { setBusy(0); }
  };
  const remove = async (p: Photo) => { const { error } = await supabase.from('photos').delete().eq('user_id', uid).eq('slot', p.slot); if (error) return say('That didn’t work. Try again.'); await drop(p); await again(); };
  return { q, photos, busy, add, remove };
}
export function PhotoSpot({ my, slot, style, label }: { my: ReturnType<typeof useMyPhotos>; slot: number; style: object; label: string }) {
  const p = my.photos.find((x) => x.slot === slot);
  return (
    <View style={[{ borderRadius: 26, overflow: 'hidden', backgroundColor: c.card }, !p && { borderWidth: 2, borderStyle: 'dashed', borderColor: c.edge }, style]}>
      <Pressable accessibilityRole="button" accessibilityLabel={p ? `Change ${label}` : `Add ${label}`} disabled={!!my.busy} onPress={() => void my.add(slot)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {p ? <PrivatePhoto bucket="photos" path={slot > 1 ? small(p.path) : p.path} label={label} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        {my.busy === slot ? <Text style={{ fontFamily: font.bold, fontSize: 15, color: p ? c.onDark : c.cream }}>Checking…</Text> : p ? null : <><Icon name="plus" color={c.hot} />{slot === 1 && <Text style={{ fontFamily: font.bold, fontSize: 15, color: c.cream, marginTop: 6 }}>Main photo</Text>}</>}
      </Pressable>
      {p && slot > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${label}`} hitSlop={10} onPress={() => void my.remove(p)} style={{ position: 'absolute', right: 6, top: 6, width: 30, height: 30, borderRadius: 11, backgroundColor: '#14110a', alignItems: 'center', justifyContent: 'center' }}><Icon name="x" size={15} color="#fff3d6" /></Pressable>}
    </View>
  );
}

export default function Photos() {
  const { me, uid } = useMe(), { save, err, setErr, onboarded } = useStep(me?.verified ? '/setup/prompts' : '/setup/selfie');
  const my = useMyPhotos(uid!, setErr), show = useShow(my.q, 'noPhotos', false), main = my.photos.find((p) => p.slot === 1);
  if (show !== 'loading' && show !== 'ready') return <EmptyState state={show} on={{ retry: () => void my.q.refetch() }} />;
  return (
    <Page back bar="Your photos" step={3} foot={<><Err>{err}</Err><P dim small>One clear photo of you. No group shots, no one else’s face.</P>
      <Button label={onboarded ? 'Done' : 'Next: prove it’s you'} disabled={!!my.busy} onPress={() => (main ? save(async () => {}) : setErr('Add your main photo first.'))} /></>}>
      <Title size={50}>Blurry <Gold>at first.</Gold></Title>
      <P dim>Only your matches ever see your photos. They start blurry and clear up as your match reads your prompts.</P>
      {show === 'loading' ? <Skeleton rows={1} height={278} /> : (
        <View style={{ flexDirection: 'row', gap: 10, height: 278 }}>
          <PhotoSpot my={my} slot={1} label="your main photo" style={{ flex: 2 }} />
          <View style={{ flex: 1, gap: 10 }}><PhotoSpot my={my} slot={2} label="photo two" style={{ flex: 1 }} /><PhotoSpot my={my} slot={3} label="photo three" style={{ flex: 1 }} /></View>
        </View>
      )}
      {my.photos.some((p) => !p.okayed_at) && <P dim small>A person is checking a photo first. Matches can’t see it until then.</P>}
      {main && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}><PrivatePhoto bucket="blurs" path={main.blur_path} label="Your photo, blurry" style={{ width: 64, height: 64, borderRadius: 20 }} /><P dim>This is what a match sees first.</P></View>}
    </Page>
  );
}
