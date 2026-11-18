export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      brands: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      curated_share_sets: {
        Row: {
          curated_share_id: string
          id: string
          library_set_id: string
        }
        Insert: {
          curated_share_id: string
          id?: string
          library_set_id: string
        }
        Update: {
          curated_share_id?: string
          id?: string
          library_set_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curated_share_sets_curated_share_id_fkey"
            columns: ["curated_share_id"]
            isOneToOne: false
            referencedRelation: "curated_shares"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curated_share_sets_library_set_id_fkey"
            columns: ["library_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      curated_shares: {
        Row: {
          created_at: string
          id: string
          label: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          token?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      insert_sets: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      library_checklist_items: {
        Row: {
          card_number: string
          created_at: string
          display_order: number | null
          id: string
          library_set_id: string
          notes: string | null
          parallel: string | null
          parallel_print_run: string | null
          player_name: string
          serial_owned: string | null
          status: Database["public"]["Enums"]["card_status"]
          subset_name: string | null
          team: string | null
          updated_at: string
          year: number | null
        }
        Insert: {
          card_number: string
          created_at?: string
          display_order?: number | null
          id?: string
          library_set_id: string
          notes?: string | null
          parallel?: string | null
          parallel_print_run?: string | null
          player_name: string
          serial_owned?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          subset_name?: string | null
          team?: string | null
          updated_at?: string
          year?: number | null
        }
        Update: {
          card_number?: string
          created_at?: string
          display_order?: number | null
          id?: string
          library_set_id?: string
          notes?: string | null
          parallel?: string | null
          parallel_print_run?: string | null
          player_name?: string
          serial_owned?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          subset_name?: string | null
          team?: string | null
          updated_at?: string
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_set_id_fkey"
            columns: ["library_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      library_sets: {
        Row: {
          brand: string
          cover_image_url: string | null
          created_at: string
          id: string
          imported_at: string | null
          insert_set_name: string | null
          name: string
          notes: string | null
          parent_set_id: string | null
          product_line: string
          set_type: Database["public"]["Enums"]["set_type"]
          source_ref: string | null
          source_url: string | null
          sport: string
          updated_at: string
          year: number
        }
        Insert: {
          brand: string
          cover_image_url?: string | null
          created_at?: string
          id?: string
          imported_at?: string | null
          insert_set_name?: string | null
          name: string
          notes?: string | null
          parent_set_id?: string | null
          product_line: string
          set_type?: Database["public"]["Enums"]["set_type"]
          source_ref?: string | null
          source_url?: string | null
          sport?: string
          updated_at?: string
          year: number
        }
        Update: {
          brand?: string
          cover_image_url?: string | null
          created_at?: string
          id?: string
          imported_at?: string | null
          insert_set_name?: string | null
          name?: string
          notes?: string | null
          parent_set_id?: string | null
          product_line?: string
          set_type?: Database["public"]["Enums"]["set_type"]
          source_ref?: string | null
          source_url?: string | null
          sport?: string
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "sets_parent_set_id_fkey"
            columns: ["parent_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      product_lines: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      set_shares: {
        Row: {
          created_at: string
          id: string
          library_set_id: string
          token: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          library_set_id: string
          token?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          library_set_id?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "set_shares_library_set_id_fkey"
            columns: ["library_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_card_status: {
        Row: {
          created_at: string
          id: string
          library_checklist_item_id: string
          notes: string | null
          serial_owned: string | null
          status: Database["public"]["Enums"]["card_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          library_checklist_item_id: string
          notes?: string | null
          serial_owned?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          library_checklist_item_id?: string
          notes?: string | null
          serial_owned?: string | null
          status?: Database["public"]["Enums"]["card_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_card_status_library_checklist_item_id_fkey"
            columns: ["library_checklist_item_id"]
            isOneToOne: false
            referencedRelation: "library_checklist_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_collection_sets: {
        Row: {
          created_at: string
          id: string
          library_set_id: string
          user_collection_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          library_set_id: string
          user_collection_id: string
        }
        Update: {
          created_at?: string
          id?: string
          library_set_id?: string
          user_collection_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "set_collections_collection_id_fkey"
            columns: ["user_collection_id"]
            isOneToOne: false
            referencedRelation: "user_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "set_collections_set_id_fkey"
            columns: ["library_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
      user_collections: {
        Row: {
          created_at: string
          id: string
          name: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          created_at: string
          email: string
          full_name: string | null
          id: string
          is_admin: boolean
          needs_share_token: string
          subscription_status: string | null
          subscription_tier: string | null
          trial_ends_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          is_admin?: boolean
          needs_share_token?: string
          subscription_status?: string | null
          subscription_tier?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          is_admin?: boolean
          needs_share_token?: string
          subscription_status?: string | null
          subscription_tier?: string | null
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      user_sets: {
        Row: {
          added_at: string
          id: string
          library_set_id: string
          notes: string | null
          user_id: string
        }
        Insert: {
          added_at?: string
          id?: string
          library_set_id: string
          notes?: string | null
          user_id: string
        }
        Update: {
          added_at?: string
          id?: string
          library_set_id?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_sets_library_set_id_fkey"
            columns: ["library_set_id"]
            isOneToOne: false
            referencedRelation: "library_sets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      import_library_set: {
        Args: {
          p_add_to_my_sets?: boolean
          p_cards: Json
          p_set: Json
        }
        Returns: Json
      }
      is_admin: { Args: never; Returns: boolean }
    }
    Enums: {
      card_status: "need" | "pending" | "owned"
      set_type: "base" | "insert" | "rainbow" | "multi_year_insert"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      card_status: ["need", "pending", "owned"],
      set_type: ["base", "insert", "rainbow", "multi_year_insert"],
    },
  },
} as const
