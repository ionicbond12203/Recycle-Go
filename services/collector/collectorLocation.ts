import type { Coordinate } from '../../types/collector';
import { supabase } from '../../lib/supabase';

export async function saveCollectorLocation(id: string, point: Coordinate) {
  const { error } = await supabase.from('collectors').upsert({
    id, latitude: point.latitude, longitude: point.longitude, updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}
