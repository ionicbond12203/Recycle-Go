export interface ContributorLocation {
  latitude: number;
  longitude: number;
}

export interface ContributorRouteInfo {
  distance: number;
  duration: number;
}

export interface ContributorStats {
  points: number;
  savedCO2: string;
  recycled: string;
}

export interface ContributorTransaction {
  id: string;
  collector_id: string;
  contributor_id: string;
  weight_kg: number;
  status: 'pending' | 'confirmed' | 'rejected';
  commission_amount?: number;
  created_at: string;
}

export interface ContributorScannedItem {
  imageUri: string;
  labels: string[];
  material: string;
  points: number;
  co2: string;
  co2Value: number;
  name: string;
  recyclable: boolean;
}

export interface ContributorScanPhoto {
  base64?: string | null;
  uri: string;
}

export interface ContributorScannedItemRecord {
  id: number;
  image_uri: string;
  material: string | null;
  name: string | null;
  points: number | null;
}
