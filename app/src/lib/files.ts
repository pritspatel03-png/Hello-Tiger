import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as Crypto from 'expo-crypto';
import { batch } from './batch';
import { supabase } from './supabase';

export class NoCamera extends Error {}
export async function pickPhoto(camera = false) {
  if (camera) {
    const ok = await ImagePicker.requestCameraPermissionsAsync();
    if (!ok.granted) throw new NoCamera();
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: !camera, aspect: [4, 5], quality: 1, cameraType: ImagePicker.CameraType.front, exif: false };
  const r = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  return r.canceled ? null : r.assets[0].uri;
}

// Saving a new JPEG also drops the location and other hidden data from the original.
async function shrink(uri: string, width: number, compress: number) {
  const img = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  return (await img.saveAsync({ format: SaveFormat.JPEG, compress })).uri;
}

async function put(bucket: string, path: string, uri: string, type: string) {
  const bytes = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(bucket).upload(path, bytes, { contentType: type });
  if (error) throw error;
  return path;
}
const name = (uid: string, ext: string) => `${uid}/${Crypto.randomUUID()}.${ext}`;

/** The 400 px copy sits next to the big one: x-l.jpg and x-s.jpg. Photos from before that have only the big one. */
export const small = <T extends string | undefined>(path: T) => path?.replace(/-l\.jpg$/, '-s.jpg') as T;
// the blurry copy is really tiny: there are no details in it to recover
export async function uploadPhoto(uid: string, uri: string) {
  const path = name(uid, 'jpg').replace(/\.jpg$/, '-l.jpg');
  await put('photos', small(path), await shrink(uri, 400, 0.7), 'image/jpeg');
  await put('photos', path, await shrink(uri, 1000, 0.7), 'image/jpeg');
  const blur_path = await put('blurs', name(uid, 'jpg'), await shrink(uri, 20, 0.5), 'image/jpeg');
  return { path, blur_path };
}
export const uploadSelfie = async (uid: string, uri: string) => put('selfies', name(uid, 'jpg'), await shrink(uri, 800, 0.7), 'image/jpeg');
export function uploadVoice(uid: string, uri: string, web: boolean) {
  return put('voice', name(uid, web ? 'webm' : 'm4a'), uri, web ? 'audio/webm' : 'audio/mp4');
}

const signed = (bucket: string) => batch<string>(async (paths) => {
  const { data } = await supabase.storage.from(bucket).createSignedUrls(paths, 60);
  return new Map((data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl]] : [])));
});
const links = { photos: signed('photos'), blurs: signed('blurs'), voice: signed('voice') };
/** A link that works for a minute, or null when the rules say no */
export const link = async (bucket: keyof typeof links, path: string) => (await links[bucket](path)) ?? null;
