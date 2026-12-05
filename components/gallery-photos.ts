export type GalleryImage = {
  id: string;
  source: string;
  name: string;
  alt: string;
  width: number;
  height: number;
};

export const galleryPhotos: readonly GalleryImage[] = [
  { id: "interior", source: "/room-113.webp", name: "Room 113 interior", alt: "Inside Room 113, with grouped desks facing the classroom display.", width: 1440, height: 1080 },
  { id: "doorway", source: "/room-door.webp", name: "Room 113 doorway", alt: "Room 113 seen through the classroom doorway.", width: 640, height: 481 },
  { id: "hallway", source: "/hallway.webp", name: "School hallway", alt: "The school hallway near Room 113.", width: 640, height: 880 },
];
