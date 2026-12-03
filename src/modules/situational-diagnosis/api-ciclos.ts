/** Dados extras usados pelas telas de ciclos (setores do cadastro do hospital). */
import { supabase } from "@/integrations/supabase/client";

export interface HospitalSector { id: string; name: string }

export async function listHospitalSectors(hospitalId: string): Promise<HospitalSector[]> {
  const { data, error } = await supabase.from("sectors").select("id, name").eq("hospital_id", hospitalId).eq("is_active", true).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as HospitalSector[];
}

/** Administrador do sistema (importa e publica modelos globais). */
export async function isSuperAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  if (error) return false;
  return Boolean(data);
}
