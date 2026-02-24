// Article interface matching the MongoDB schema served by the backend
export interface Article {
  _id: string;
  title: string;
  coverImage?: string;
  publisherName: string;
  publisherLogo?: string;
  authorName?: string;
  datePosted: string;
  quickSummary: string;
  detailedSummary: string;
  sourceUrl: string;
  originalContent?: string;
  category: string;
}
