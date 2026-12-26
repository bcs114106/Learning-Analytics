export function courseName(name: string | null | undefined) {
  return name?.replace(/^_資8_(?=114-1)|^__(?=115-1)/, '') ?? '未命名課程'
}
