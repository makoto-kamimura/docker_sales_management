import type { IdeaStatus } from "./adminTypes";
import { shrinkPhoto } from "./photos";

/** アイデアのステータス (表示順。API の Idea::STATUSES と揃える) */
export const IDEA_STATUSES: { key: IdeaStatus; label: string; badge: string }[] = [
  { key: "idea", label: "アイデア", badge: "badge-accent" },
  { key: "designing", label: "設計中", badge: "badge-accent" },
  { key: "prototyping", label: "試作中", badge: "badge-accent" },
  { key: "modeled", label: "モデル化済み", badge: "badge-success" },
  { key: "dropped", label: "見送り", badge: "badge-muted" },
];

export const ideaBadge = (status: IdeaStatus) => IDEA_STATUSES.find((s) => s.key === status)?.badge ?? "badge-muted";

/** 1つのアイデアに登録できる画像の枚数 (API の Idea::MAX_IMAGES と揃える) */
export const IDEA_MAX_IMAGES = 10;
export const IDEA_IMAGE_ACCEPT = "image/jpeg,image/png,image/webp";

/** 選んだ画像を縮小して (EXIF も取り除く) FormData に足す */
export async function appendImages(data: FormData, param: string, files: File[]) {
  for (const file of files) data.append(param, await shrinkPhoto(file));
}
