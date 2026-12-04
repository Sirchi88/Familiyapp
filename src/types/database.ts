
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
            "ai_actions": {
                  Row: {
                    "conversation_id": string,"created_at": string,"decided_at": string | null,"family_id": string,"id": string,"kind": string,"member_id": string,"message_id": string | null,"payload": NonNullable<Json>,"result_message": string | null,"status": string,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"created_at"?: string,"decided_at"?: string | null,"family_id": string,"id"?: string,"kind": string,"member_id": string,"message_id"?: string | null,"payload": NonNullable<Json>,"result_message"?: string | null,"status"?: string,"summary": string
                  }
                  Update: {
                    "conversation_id"?: string,"created_at"?: string,"decided_at"?: string | null,"family_id"?: string,"id"?: string,"kind"?: string,"member_id"?: string,"message_id"?: string | null,"payload"?: NonNullable<Json>,"result_message"?: string | null,"status"?: string,"summary"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_actions_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_actions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_actions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_actions_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "ai_messages"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_conversations": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"member_id": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"member_id": string,"title"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_conversations_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_conversations_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"family_id": string,"id": string,"input_tokens": number | null,"output_tokens": number | null,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"family_id": string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"role": string
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_messages_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"budgets": {
                  Row: {
                    "amount": number,"category_id": string,"created_at": string,"family_id": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_id": string,"created_at"?: string,"family_id": string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"category_id"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "budgets_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "finance_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "budgets_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_categories": {
                  Row: {
                    "color": string,"created_at": string,"family_id": string,"id": string,"key": string | null,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color": string,"created_at"?: string,"family_id": string,"id"?: string,"key"?: string | null,"name": string,"sort"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"key"?: string | null,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_categories_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_event_comments": {
                  Row: {
                    "author_member_id": string | null,"body": string,"created_at": string,"event_id": string,"family_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_member_id"?: string | null,"body": string,"created_at"?: string,"event_id": string,"family_id": string,"id"?: string
                  }
                  Update: {
                    "author_member_id"?: string | null,"body"?: string,"created_at"?: string,"event_id"?: string,"family_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_event_comments_author_member_id_fkey"
      columns: ["author_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_comments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_comments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_event_members": {
                  Row: {
                    "event_id": string,"family_id": string,"member_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"family_id": string,"member_id": string
                  }
                  Update: {
                    "event_id"?: string,"family_id"?: string,"member_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_event_members_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_members_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_event_members_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_events": {
                  Row: {
                    "all_day": boolean,"category_id": string | null,"color": string | null,"created_at": string,"created_by": string | null,"description": string | null,"dropoff_member_id": string | null,"ends_at": string,"external_uid": string | null,"family_id": string,"id": string,"location": string | null,"pickup_member_id": string | null,"recurrence_date": string | null,"recurrence_exceptions": (string)[],"recurrence_parent_id": string | null,"recurrence_rule": string | null,"recurrence_until": string | null,"reminder_minutes": (number)[],"source": string,"starts_at": string,"subscription_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dropoff_member_id"?: string | null,"ends_at": string,"external_uid"?: string | null,"family_id": string,"id"?: string,"location"?: string | null,"pickup_member_id"?: string | null,"recurrence_date"?: string | null,"recurrence_exceptions"?: (string)[],"recurrence_parent_id"?: string | null,"recurrence_rule"?: string | null,"recurrence_until"?: string | null,"reminder_minutes"?: (number)[],"source"?: string,"starts_at": string,"subscription_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"category_id"?: string | null,"color"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"dropoff_member_id"?: string | null,"ends_at"?: string,"external_uid"?: string | null,"family_id"?: string,"id"?: string,"location"?: string | null,"pickup_member_id"?: string | null,"recurrence_date"?: string | null,"recurrence_exceptions"?: (string)[],"recurrence_parent_id"?: string | null,"recurrence_rule"?: string | null,"recurrence_until"?: string | null,"reminder_minutes"?: (number)[],"source"?: string,"starts_at"?: string,"subscription_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "calendar_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_dropoff_member_id_fkey"
      columns: ["dropoff_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_pickup_member_id_fkey"
      columns: ["pickup_member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_recurrence_parent_id_fkey"
      columns: ["recurrence_parent_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_events_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "calendar_subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_subscriptions": {
                  Row: {
                    "category_id": string | null,"created_at": string,"created_by": string | null,"enabled": boolean,"family_id": string,"id": string,"last_count": number | null,"last_error": string | null,"last_synced_at": string | null,"name": string,"updated_at": string,"url": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"enabled"?: boolean,"family_id": string,"id"?: string,"last_count"?: number | null,"last_error"?: string | null,"last_synced_at"?: string | null,"name": string,"updated_at"?: string,"url": string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"enabled"?: boolean,"family_id"?: string,"id"?: string,"last_count"?: number | null,"last_error"?: string | null,"last_synced_at"?: string | null,"name"?: string,"updated_at"?: string,"url"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_subscriptions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "calendar_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "calendar_subscriptions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"contacts": {
                  Row: {
                    "address": string | null,"created_at": string,"email": string | null,"family_id": string,"favorite": boolean,"id": string,"kind": string,"member_id": string | null,"mobile": string | null,"name": string,"notes": string | null,"phone": string | null,"role_note": string | null,"share_with_caregivers": boolean,"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"family_id": string,"favorite"?: boolean,"id"?: string,"kind"?: string,"member_id"?: string | null,"mobile"?: string | null,"name": string,"notes"?: string | null,"phone"?: string | null,"role_note"?: string | null,"share_with_caregivers"?: boolean,"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"created_at"?: string,"email"?: string | null,"family_id"?: string,"favorite"?: boolean,"id"?: string,"kind"?: string,"member_id"?: string | null,"mobile"?: string | null,"name"?: string,"notes"?: string | null,"phone"?: string | null,"role_note"?: string | null,"share_with_caregivers"?: boolean,"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contacts_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contacts_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_layouts": {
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
                },"documents": {
                  Row: {
                    "amount": number | null,"created_at": string,"created_by": string | null,"document_date": string | null,"due_date": string | null,"due_note": string | null,"family_id": string,"file_name": string | null,"file_path": string | null,"file_size": number | null,"file_type": string | null,"id": string,"issuer": string | null,"kind": string,"member_id": string | null,"notes": string | null,"paid": boolean,"recurring_id": string | null,"share_with_caregivers": boolean,"title": string,"transaction_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"created_at"?: string,"created_by"?: string | null,"document_date"?: string | null,"due_date"?: string | null,"due_note"?: string | null,"family_id": string,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"file_type"?: string | null,"id"?: string,"issuer"?: string | null,"kind"?: string,"member_id"?: string | null,"notes"?: string | null,"paid"?: boolean,"recurring_id"?: string | null,"share_with_caregivers"?: boolean,"title": string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"created_at"?: string,"created_by"?: string | null,"document_date"?: string | null,"due_date"?: string | null,"due_note"?: string | null,"family_id"?: string,"file_name"?: string | null,"file_path"?: string | null,"file_size"?: number | null,"file_type"?: string | null,"id"?: string,"issuer"?: string | null,"kind"?: string,"member_id"?: string | null,"notes"?: string | null,"paid"?: boolean,"recurring_id"?: string | null,"share_with_caregivers"?: boolean,"title"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_recurring_id_fkey"
      columns: ["recurring_id"]
isOneToOne: false
      referencedRelation: "recurring_payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"families": {
                  Row: {
                    "ai_daily_limit": number,"created_at": string,"created_by": string | null,"id": string,"latitude": number | null,"locale": string,"location_name": string | null,"longitude": number | null,"name": string,"state_code": string,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_daily_limit"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name": string,"state_code"?: string,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "ai_daily_limit"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"latitude"?: number | null,"locale"?: string,"location_name"?: string | null,"longitude"?: number | null,"name"?: string,"state_code"?: string,"timezone"?: string,"updated_at"?: string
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
                },"finance_categories": {
                  Row: {
                    "color": string,"created_at": string,"family_id": string,"id": string,"key": string | null,"kind": Database["public"]['Enums']["money_kind"],"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"family_id": string,"id"?: string,"key"?: string | null,"kind"?: Database["public"]['Enums']["money_kind"],"name": string,"sort"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"key"?: string | null,"kind"?: Database["public"]['Enums']["money_kind"],"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "finance_categories_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_plan_entries": {
                  Row: {
                    "cooked_at": string | null,"created_at": string,"created_by": string | null,"date": string,"family_id": string,"id": string,"notes": string | null,"recipe_id": string | null,"servings": number,"slot": Database["public"]['Enums']["meal_slot"],"title": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cooked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"date": string,"family_id": string,"id"?: string,"notes"?: string | null,"recipe_id"?: string | null,"servings"?: number,"slot"?: Database["public"]['Enums']["meal_slot"],"title"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cooked_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"date"?: string,"family_id"?: string,"id"?: string,"notes"?: string | null,"recipe_id"?: string | null,"servings"?: number,"slot"?: Database["public"]['Enums']["meal_slot"],"title"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_plan_entries_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plan_entries_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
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
                },"notification_log": {
                  Row: {
                    "key": string,"member_id": string,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"member_id": string,"sent_at"?: string
                  }
                  Update: {
                    "key"?: string,"member_id"?: string,"sent_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_log_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_prefs": {
                  Row: {
                    "birthdays": boolean,"deadlines": boolean,"event_lead_minutes": number,"events": boolean,"events_only_mine": boolean,"family_id": string,"member_id": string,"morning": boolean,"morning_time": string,"shopping": boolean,"updated_at": string,"waste": boolean,"waste_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birthdays"?: boolean,"deadlines"?: boolean,"event_lead_minutes"?: number,"events"?: boolean,"events_only_mine"?: boolean,"family_id": string,"member_id": string,"morning"?: boolean,"morning_time"?: string,"shopping"?: boolean,"updated_at"?: string,"waste"?: boolean,"waste_time"?: string
                  }
                  Update: {
                    "birthdays"?: boolean,"deadlines"?: boolean,"event_lead_minutes"?: number,"events"?: boolean,"events_only_mine"?: boolean,"family_id"?: string,"member_id"?: string,"morning"?: boolean,"morning_time"?: string,"shopping"?: boolean,"updated_at"?: string,"waste"?: boolean,"waste_time"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notification_prefs_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notification_prefs_member_id_fkey"
      columns: ["member_id"]
isOneToOne: true
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"outings": {
                  Row: {
                    "calendar_event_id": string | null,"created_at": string,"created_by": string | null,"date": string | null,"end_time": string | null,"family_id": string,"id": string,"memory": string | null,"notes": string | null,"participant_ids": (string)[],"place_id": string | null,"rating": number | null,"start_time": string | null,"status": Database["public"]['Enums']["outing_status"],"title": string,"transaction_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_event_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"date"?: string | null,"end_time"?: string | null,"family_id": string,"id"?: string,"memory"?: string | null,"notes"?: string | null,"participant_ids"?: (string)[],"place_id"?: string | null,"rating"?: number | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["outing_status"],"title": string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "calendar_event_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"date"?: string | null,"end_time"?: string | null,"family_id"?: string,"id"?: string,"memory"?: string | null,"notes"?: string | null,"participant_ids"?: (string)[],"place_id"?: string | null,"rating"?: number | null,"start_time"?: string | null,"status"?: Database["public"]['Enums']["outing_status"],"title"?: string,"transaction_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "outings_calendar_event_id_fkey"
      columns: ["calendar_event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outings_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outings_place_id_fkey"
      columns: ["place_id"]
isOneToOne: false
      referencedRelation: "places"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "outings_transaction_id_fkey"
      columns: ["transaction_id"]
isOneToOne: false
      referencedRelation: "transactions"
      referencedColumns: ["id"]
    }
                  ]
                },"packing_items": {
                  Row: {
                    "created_at": string,"family_id": string,"id": string,"member_id": string | null,"name": string,"outing_id": string,"packed": boolean,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"id"?: string,"member_id"?: string | null,"name": string,"outing_id": string,"packed"?: boolean,"sort"?: number
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"id"?: string,"member_id"?: string | null,"name"?: string,"outing_id"?: string,"packed"?: boolean,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "packing_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_items_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_items_outing_id_fkey"
      columns: ["outing_id"]
isOneToOne: false
      referencedRelation: "outings"
      referencedColumns: ["id"]
    }
                  ]
                },"packing_template_items": {
                  Row: {
                    "family_id": string,"id": string,"name": string,"sort": number,"template_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"id"?: string,"name": string,"sort"?: number,"template_id": string
                  }
                  Update: {
                    "family_id"?: string,"id"?: string,"name"?: string,"sort"?: number,"template_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packing_template_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "packing_template_items_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "packing_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"packing_templates": {
                  Row: {
                    "auto_apply": boolean,"created_at": string,"family_id": string,"id": string,"key": string | null,"name": string,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auto_apply"?: boolean,"created_at"?: string,"family_id": string,"id"?: string,"key"?: string | null,"name": string,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "auto_apply"?: boolean,"created_at"?: string,"family_id"?: string,"id"?: string,"key"?: string | null,"name"?: string,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "packing_templates_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"pantry_items": {
                  Row: {
                    "best_before": string | null,"category": string,"created_at": string,"family_id": string,"id": string,"location": Database["public"]['Enums']["pantry_location"],"min_quantity": number | null,"name": string,"notes": string | null,"product_id": string | null,"quantity": number | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "best_before"?: string | null,"category"?: string,"created_at"?: string,"family_id": string,"id"?: string,"location"?: Database["public"]['Enums']["pantry_location"],"min_quantity"?: number | null,"name": string,"notes"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "best_before"?: string | null,"category"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"location"?: Database["public"]['Enums']["pantry_location"],"min_quantity"?: number | null,"name"?: string,"notes"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pantry_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pantry_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"places": {
                  Row: {
                    "address": string | null,"category": string,"cost_note": string | null,"created_at": string,"created_by": string | null,"distance_km": number | null,"drive_minutes": number | null,"family_id": string,"favorite": boolean,"id": string,"min_age": number | null,"name": string,"notes": string | null,"opening_note": string | null,"setting": Database["public"]['Enums']["place_setting"],"updated_at": string,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"category"?: string,"cost_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"distance_km"?: number | null,"drive_minutes"?: number | null,"family_id": string,"favorite"?: boolean,"id"?: string,"min_age"?: number | null,"name": string,"notes"?: string | null,"opening_note"?: string | null,"setting"?: Database["public"]['Enums']["place_setting"],"updated_at"?: string,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"category"?: string,"cost_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"distance_km"?: number | null,"drive_minutes"?: number | null,"family_id"?: string,"favorite"?: boolean,"id"?: string,"min_age"?: number | null,"name"?: string,"notes"?: string | null,"opening_note"?: string | null,"setting"?: Database["public"]['Enums']["place_setting"],"updated_at"?: string,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "places_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "category": string,"created_at": string,"default_store_id": string | null,"default_unit": string | null,"family_id": string,"id": string,"name": string,"updated_at": string,"use_count": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string,"created_at"?: string,"default_store_id"?: string | null,"default_unit"?: string | null,"family_id": string,"id"?: string,"name": string,"updated_at"?: string,"use_count"?: number
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"default_store_id"?: string | null,"default_unit"?: string | null,"family_id"?: string,"id"?: string,"name"?: string,"updated_at"?: string,"use_count"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_default_store_id_fkey"
      columns: ["default_store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "products_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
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
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"family_id": string,"id": string,"last_success_at": string | null,"member_id": string,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"family_id": string,"id"?: string,"last_success_at"?: string | null,"member_id": string,"p256dh": string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"family_id"?: string,"id"?: string,"last_success_at"?: string | null,"member_id"?: string,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "push_subscriptions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    }
                  ]
                },"recipe_ingredients": {
                  Row: {
                    "family_id": string,"id": string,"name": string,"note": string | null,"product_id": string | null,"quantity": number | null,"recipe_id": string,"sort": number,"unit": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"id"?: string,"name": string,"note"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"recipe_id": string,"sort"?: number,"unit"?: string | null
                  }
                  Update: {
                    "family_id"?: string,"id"?: string,"name"?: string,"note"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"recipe_id"?: string,"sort"?: number,"unit"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipe_ingredients_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recipe_ingredients_recipe_id_fkey"
      columns: ["recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    }
                  ]
                },"recipes": {
                  Row: {
                    "cook_minutes": number | null,"created_at": string,"created_by": string | null,"description": string | null,"family_id": string,"favorite": boolean,"id": string,"image_url": string | null,"notes": string | null,"prep_minutes": number | null,"servings": number,"source_url": string | null,"steps": (string)[],"tags": (string)[],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cook_minutes"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"family_id": string,"favorite"?: boolean,"id"?: string,"image_url"?: string | null,"notes"?: string | null,"prep_minutes"?: number | null,"servings"?: number,"source_url"?: string | null,"steps"?: (string)[],"tags"?: (string)[],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "cook_minutes"?: number | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"family_id"?: string,"favorite"?: boolean,"id"?: string,"image_url"?: string | null,"notes"?: string | null,"prep_minutes"?: number | null,"servings"?: number,"source_url"?: string | null,"steps"?: (string)[],"tags"?: (string)[],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recipes_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"recurring_payments": {
                  Row: {
                    "active": boolean,"amount": number,"category_id": string | null,"contract_end": string | null,"created_at": string,"family_id": string,"id": string,"interval": Database["public"]['Enums']["payment_interval"],"kind": Database["public"]['Enums']["money_kind"],"name": string,"next_due": string,"notes": string | null,"notice_days": number | null,"provider": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"amount": number,"category_id"?: string | null,"contract_end"?: string | null,"created_at"?: string,"family_id": string,"id"?: string,"interval"?: Database["public"]['Enums']["payment_interval"],"kind"?: Database["public"]['Enums']["money_kind"],"name": string,"next_due": string,"notes"?: string | null,"notice_days"?: number | null,"provider"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"amount"?: number,"category_id"?: string | null,"contract_end"?: string | null,"created_at"?: string,"family_id"?: string,"id"?: string,"interval"?: Database["public"]['Enums']["payment_interval"],"kind"?: Database["public"]['Enums']["money_kind"],"name"?: string,"next_due"?: string,"notes"?: string | null,"notice_days"?: number | null,"provider"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recurring_payments_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "finance_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recurring_payments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"rooms": {
                  Row: {
                    "created_at": string,"family_id": string,"icon": string,"id": string,"name": string,"notes": string | null,"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"family_id": string,"icon"?: string,"id"?: string,"name": string,"notes"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"family_id"?: string,"icon"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "rooms_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"savings_goals": {
                  Row: {
                    "color": string,"created_at": string,"family_id": string,"id": string,"name": string,"saved_amount": number,"target_amount": number,"target_date": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"family_id": string,"id"?: string,"name": string,"saved_amount"?: number,"target_amount": number,"target_date"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"name"?: string,"saved_amount"?: number,"target_amount"?: number,"target_date"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "savings_goals_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"share_links": {
                  Row: {
                    "created_at": string,"created_by": string | null,"family_id": string,"id": string,"kind": string,"last_used_at": string | null,"name": string,"revoked_at": string | null,"token_hash": string,"token_hint": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"family_id": string,"id"?: string,"kind": string,"last_used_at"?: string | null,"name": string,"revoked_at"?: string | null,"token_hash": string,"token_hint": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"family_id"?: string,"id"?: string,"kind"?: string,"last_used_at"?: string | null,"name"?: string,"revoked_at"?: string | null,"token_hash"?: string,"token_hint"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "share_links_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"shopping_items": {
                  Row: {
                    "added_by": string | null,"category": string,"checked": boolean,"checked_at": string | null,"checked_by": string | null,"created_at": string,"family_id": string,"id": string,"name": string,"note": string | null,"product_id": string | null,"quantity": number | null,"source_meal_id": string | null,"source_recipe_id": string | null,"store_id": string | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by"?: string | null,"category"?: string,"checked"?: boolean,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"family_id": string,"id"?: string,"name": string,"note"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"source_meal_id"?: string | null,"source_recipe_id"?: string | null,"store_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "added_by"?: string | null,"category"?: string,"checked"?: boolean,"checked_at"?: string | null,"checked_by"?: string | null,"created_at"?: string,"family_id"?: string,"id"?: string,"name"?: string,"note"?: string | null,"product_id"?: string | null,"quantity"?: number | null,"source_meal_id"?: string | null,"source_recipe_id"?: string | null,"store_id"?: string | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shopping_items_added_by_fkey"
      columns: ["added_by"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_checked_by_fkey"
      columns: ["checked_by"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_source_meal_id_fkey"
      columns: ["source_meal_id"]
isOneToOne: false
      referencedRelation: "meal_plan_entries"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_source_recipe_id_fkey"
      columns: ["source_recipe_id"]
isOneToOne: false
      referencedRelation: "recipes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "shopping_items_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
      referencedColumns: ["id"]
    }
                  ]
                },"stores": {
                  Row: {
                    "color": string,"created_at": string,"family_id": string,"id": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"family_id": string,"id"?: string,"name": string,"sort"?: number
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"family_id"?: string,"id"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "stores_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    }
                  ]
                },"task_assignments": {
                  Row: {
                    "family_id": string,"member_id": string,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "family_id": string,"member_id": string,"task_id": string
                  }
                  Update: {
                    "family_id"?: string,"member_id"?: string,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_assignments_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_assignments_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_completions": {
                  Row: {
                    "completed_at": string,"due_date": string | null,"family_id": string,"id": string,"member_id": string | null,"points": number,"task_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"due_date"?: string | null,"family_id": string,"id"?: string,"member_id"?: string | null,"points"?: number,"task_id": string
                  }
                  Update: {
                    "completed_at"?: string,"due_date"?: string | null,"family_id"?: string,"id"?: string,"member_id"?: string | null,"points"?: number,"task_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_completions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_completions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_completions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "completed_at": string | null,"completed_by": string | null,"created_at": string,"created_by": string | null,"description": string | null,"due_date": string | null,"family_id": string,"id": string,"kind": Database["public"]['Enums']["task_kind"],"points": number,"priority": Database["public"]['Enums']["task_priority"],"recurrence_rule": string | null,"reminder_minutes": (number)[],"room_id": string | null,"source_event_id": string | null,"status": Database["public"]['Enums']["task_status"],"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"family_id": string,"id"?: string,"kind"?: Database["public"]['Enums']["task_kind"],"points"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence_rule"?: string | null,"reminder_minutes"?: (number)[],"room_id"?: string | null,"source_event_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title": string,"updated_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"completed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string | null,"due_date"?: string | null,"family_id"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["task_kind"],"points"?: number,"priority"?: Database["public"]['Enums']["task_priority"],"recurrence_rule"?: string | null,"reminder_minutes"?: (number)[],"room_id"?: string | null,"source_event_id"?: string | null,"status"?: Database["public"]['Enums']["task_status"],"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_completed_by_fkey"
      columns: ["completed_by"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_room_id_fkey"
      columns: ["room_id"]
isOneToOne: false
      referencedRelation: "rooms"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_source_event_id_fkey"
      columns: ["source_event_id"]
isOneToOne: false
      referencedRelation: "calendar_events"
      referencedColumns: ["id"]
    }
                  ]
                },"transactions": {
                  Row: {
                    "amount": number,"category_id": string | null,"counterparty": string | null,"created_at": string,"created_by": string | null,"date": string,"description": string,"family_id": string,"id": string,"import_hash": string | null,"kind": Database["public"]['Enums']["money_kind"],"member_id": string | null,"notes": string | null,"recurring_id": string | null,"source": string,"store_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"category_id"?: string | null,"counterparty"?: string | null,"created_at"?: string,"created_by"?: string | null,"date": string,"description": string,"family_id": string,"id"?: string,"import_hash"?: string | null,"kind"?: Database["public"]['Enums']["money_kind"],"member_id"?: string | null,"notes"?: string | null,"recurring_id"?: string | null,"source"?: string,"store_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"category_id"?: string | null,"counterparty"?: string | null,"created_at"?: string,"created_by"?: string | null,"date"?: string,"description"?: string,"family_id"?: string,"id"?: string,"import_hash"?: string | null,"kind"?: Database["public"]['Enums']["money_kind"],"member_id"?: string | null,"notes"?: string | null,"recurring_id"?: string | null,"source"?: string,"store_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transactions_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "finance_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_family_id_fkey"
      columns: ["family_id"]
isOneToOne: false
      referencedRelation: "families"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "family_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_recurring_id_fkey"
      columns: ["recurring_id"]
isOneToOne: false
      referencedRelation: "recurring_payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transactions_store_id_fkey"
      columns: ["store_id"]
isOneToOne: false
      referencedRelation: "stores"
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
"ai_requests_today":
{ Args: { "p_family_id": string }; Returns: number
                           },
"apply_packing_template":
{ Args: { "p_outing_id": string,"p_template_id": string }; Returns: number
                           },
"book_recurring":
{ Args: { "p_family_id": string,"p_until"?: string }; Returns: number
                           },
"calendar_feed_data":
{ Args: { "p_token": string }; Returns: Json
                           },
"complete_task":
{ Args: { "p_next_due"?: string,"p_task_id": string }; Returns: undefined
                           },
"cook_meal":
{ Args: { "p_deduct"?: boolean,"p_entry_id": string }; Returns: number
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
"display_data":
{ Args: { "p_from": string,"p_to": string,"p_today": string,"p_token": string }; Returns: Json
                           },
"family_event_records":
{ Args: { "p_family_id": string,"p_from": string,"p_to": string,"p_with_details": boolean }; Returns: Json
                           },
"family_role_of_current_user":
{ Args: { "p_family_id": string }; Returns: Database["public"]['Enums']["family_role"]
                           },
"finish_shopping":
{ Args: { "p_family_id": string,"p_to_pantry"?: boolean }; Returns: number
                           },
"has_module_access":
{ Args: { "p_family_id": string,"p_min": Database["public"]['Enums']["access_level"],"p_module": Database["public"]['Enums']["app_module"] }; Returns: boolean
                           },
"is_contact_kind":
{ Args: { "p": string }; Returns: boolean
                           },
"is_document_kind":
{ Args: { "p": string }; Returns: boolean
                           },
"is_family_admin":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"is_family_caregiver":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"is_family_member":
{ Args: { "p_family_id": string }; Returns: boolean
                           },
"is_place_category":
{ Args: { "p": string }; Returns: boolean
                           },
"is_product_category":
{ Args: { "p": string }; Returns: boolean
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
                           },
"pantry_add":
{ Args: { "p_category": string,"p_family_id": string,"p_name": string,"p_product_id": string,"p_quantity": number,"p_unit": string }; Returns: undefined
                           },
"pantry_location_for":
{ Args: { "p_category": string }; Returns: Database["public"]['Enums']["pantry_location"]
                           },
"reopen_task":
{ Args: { "p_task_id": string }; Returns: undefined
                           },
"seed_family_defaults":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"seed_finance_defaults":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"seed_packing_defaults":
{ Args: { "p_family_id": string }; Returns: undefined
                           },
"share_link_family":
{ Args: { "p_kind": string,"p_token": string }; Returns: string
                           },
"share_token_hash":
{ Args: { "p_token": string }; Returns: string
                           },
"storage_family_id":
{ Args: { "p_name": string }; Returns: string
                           }
          }
          Enums: {
            "access_level": "none"|"read"|"write","app_module": "dashboard"|"calendar"|"meals"|"shopping"|"household"|"finance"|"trips"|"family"|"documents"|"ai"|"settings","family_role": "admin"|"parent"|"child"|"caregiver","meal_slot": "breakfast"|"lunch"|"dinner"|"snack","money_kind": "expense"|"income","outing_status": "idea"|"planned"|"done"|"cancelled","pantry_location": "fridge"|"freezer"|"pantry"|"cellar"|"other","payment_interval": "monthly"|"quarterly"|"halfyearly"|"yearly","place_setting": "indoor"|"outdoor"|"mixed","task_kind": "task"|"cleaning"|"plants"|"maintenance"|"project","task_priority": "low"|"normal"|"high","task_status": "open"|"done"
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
            "access_level": ["none", "read", "write"],"app_module": ["dashboard", "calendar", "meals", "shopping", "household", "finance", "trips", "family", "documents", "ai", "settings"],"family_role": ["admin", "parent", "child", "caregiver"],"meal_slot": ["breakfast", "lunch", "dinner", "snack"],"money_kind": ["expense", "income"],"outing_status": ["idea", "planned", "done", "cancelled"],"pantry_location": ["fridge", "freezer", "pantry", "cellar", "other"],"payment_interval": ["monthly", "quarterly", "halfyearly", "yearly"],"place_setting": ["indoor", "outdoor", "mixed"],"task_kind": ["task", "cleaning", "plants", "maintenance", "project"],"task_priority": ["low", "normal", "high"],"task_status": ["open", "done"]
          }
        }
} as const
