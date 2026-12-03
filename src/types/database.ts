
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "dashboard_layouts": {
                  Row: {
                    "family_id": string,"tiles": NonNullable<Json>,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"tiles"?: NonNullable<Json>,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "family_id"?: string,"tiles"?: NonNullable<Json>,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_layouts_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"latitude": number | null,"locale": string,"location_name": string | null,"longitude": number | null,"name": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name": string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"family_invitations": {
                  Row: {
                    "accepted_at": string | null,"accepted_by": string | null,"code": string,"created_at": string,"created_by": string | null,"expires_at": string,"family_id": string,"id": string,"member_id": string | null,"role": Database["public"]['Enums']["family_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"family_id": string,"id"?: string,"member_id"?: string | null,"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_by"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string | null,"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_invitations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "family_invitations_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"family_members": {
                  Row: {
                    "birthday": string | null,"color": string,"created_at": string,"display_name": string,"family_id": string,"id": string,"is_active": boolean,"role": Database["public"]['Enums']["family_role"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name": string,"family_id": string,"id"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "birthday"?: string | null,"color"?: string,"created_at"?: string,"display_name"?: string,"family_id"?: string,"id"?: string,"is_active"?: boolean,"role"?: Database["public"]['Enums']["family_role"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"family_role_permissions": {
                  Row: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"module": Database["public"]['Enums']["app_module"],"role": Database["public"]['Enums']["family_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"module": Database["public"]['Enums']["app_module"],"role": Database["public"]['Enums']["family_role"]
                  }
                  Update: {
                    "access"?: Database["public"]['Enums']["access_level"],"family_id"?: string,"module"?: Database["public"]['Enums']["app_module"],"role"?: Database["public"]['Enums']["family_role"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "family_role_permissions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"member_permission_overrides": {
                  Row: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"member_id": string,"module": Database["public"]['Enums']["app_module"]
                  }
                  ComputedFields: never
                  Insert: {
                    "access": Database["public"]['Enums']["access_level"],"family_id": string,"member_id": string,"module": Database["public"]['Enums']["app_module"]
                  }
                  Update: {
                    "access"?: Database["public"]['Enums']["access_level"],"family_id"?: string,"member_id"?: string,"module"?: Database["public"]['Enums']["app_module"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "member_permission_overrides_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "member_permission_overrides_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active_family_id": string | null,"created_at": string,"display_name": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_family_id"?: string | null,"created_at"?: string,"display_name"?: string,"id": string,"updated_at"?: string
                  }
                  Update: {
                    "active_family_id"?: string | null,"created_at"?: string,"display_name"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_active_family_fk"
      columns: ["active_family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_code": string,"p_display_name": string }; Returns: string
                           },
"create_family":
{ Args: { "p_color"?: string,"p_display_name": string,"p_name": string }; Returns: string
                           },
"current_member_id":
{ Args: { "p_family_id": string }; Returns: string
                           },
"default_access":
{ Args: { "p_module": Database["public"]['Enums']["app_module"],"p_role": Database["public"]['Enums']["family_role"] }; Returns: Database["public"]['Enums']["access_level"]
                           },
"family_role_of_current_user":
{ Args: { "p_family_id": string }; Returns: Database["public"]['Enums']["family_role"]
                           },
"has_module_access":
{ Args: { "p_family_id": string,"p_min": Database["public"]['Enums']["access_level"],"p_module": Database["public"]['Enums']["app_module"] }; Returns: boolean
                           },
"is_family_admin":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"is_family_member":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"leave_family":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"module_access":
{ Args: { "p_family_id": string,"p_module": Database["public"]['Enums']["app_module"] }; Returns: Database["public"]['Enums']["access_level"]
                           },
"my_permissions":
{ Args: { "p_family_id": string }; Returns: {
              "access": Database["public"]['Enums']["access_level"],"module": Database["public"]['Enums']["app_module"]
            }[]
                           }
          }
          Enums: {
            "access_level": "none"|"read"|"write","app_module": "dashboard"|"calendar"|"meals"|"shopping"|"household"|"finance"|"trips"|"family"|"documents"|"ai"|"settings","family_role": "admin"|"parent"|"child"|"caregiver"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "access_level": ["none", "read", "write"],"app_module": ["dashboard", "calendar", "meals", "shopping", "household", "finance", "trips", "family", "documents", "ai", "settings"],"family_role": ["admin", "parent", "child", "caregiver"]
          }
        }
} as const
