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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      data_imports: {
        Row: {
          approved_at: string | null
          capabilities: Json | null
          created_at: string
          id: string
          inventory_rows: number | null
          mode: string
          products_count: number | null
          quality_status: Json | null
          sales_rows: number | null
          state: NonNullable<Json>
          status: string
          store_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          capabilities?: Json | null
          created_at?: string
          id?: string
          inventory_rows?: number | null
          mode?: string
          products_count?: number | null
          quality_status?: Json | null
          sales_rows?: number | null
          state?: NonNullable<Json>
          status?: string
          store_id: string
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          capabilities?: Json | null
          created_at?: string
          id?: string
          inventory_rows?: number | null
          mode?: string
          products_count?: number | null
          quality_status?: Json | null
          sales_rows?: number | null
          state?: NonNullable<Json>
          status?: string
          store_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_imports_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      import_files: {
        Row: {
          created_at: string
          file_name: string
          file_type: string
          id: string
          import_id: string
          size_bytes: number
          storage_path: string
          store_id: string
          stored: boolean
          used_as: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_type: string
          id?: string
          import_id: string
          size_bytes: number
          storage_path: string
          store_id: string
          stored?: boolean
          used_as?: string | null
        }
        Update: {
          created_at?: string
          file_name?: string
          file_type?: string
          id?: string
          import_id?: string
          size_bytes?: number
          storage_path?: string
          store_id?: string
          stored?: boolean
          used_as?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "import_files_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "data_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "import_files_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_records: {
        Row: {
          id: string
          import_id: string
          position: number
          product_id: string
          product_name: string | null
          reorder_level: number | null
          sku: string | null
          source_row: number
          stock_quantity: number
          store_id: string
          unit_cost: number | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          import_id: string
          position: number
          product_id: string
          product_name?: string | null
          reorder_level?: number | null
          sku?: string | null
          source_row: number
          stock_quantity: number
          store_id: string
          unit_cost?: number | null
        }
        Update: {
          id?: string
          import_id?: string
          position?: number
          product_id?: string
          product_name?: string | null
          reorder_level?: number | null
          sku?: string | null
          source_row?: number
          stock_quantity?: number
          store_id?: string
          unit_cost?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inventory_records_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "data_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_records_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_records_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          display_name: string | null
          id: string
          import_id: string
          name: string | null
          position: number
          product_key: string
          sku: string | null
          store_id: string
        }
        ComputedFields: never
        Insert: {
          display_name?: string | null
          id?: string
          import_id: string
          name?: string | null
          position: number
          product_key: string
          sku?: string | null
          store_id: string
        }
        Update: {
          display_name?: string | null
          id?: string
          import_id?: string
          name?: string | null
          position?: number
          product_key?: string
          sku?: string | null
          store_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "data_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      quality_issues: {
        Row: {
          dataset: string | null
          fix: string | null
          id: string
          impact: string | null
          import_id: string
          issue_code: string | null
          level: string
          location: string | null
          position: number
          store_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          dataset?: string | null
          fix?: string | null
          id?: string
          impact?: string | null
          import_id: string
          issue_code?: string | null
          level: string
          location?: string | null
          position: number
          store_id: string
          title: string
        }
        Update: {
          dataset?: string | null
          fix?: string | null
          id?: string
          impact?: string | null
          import_id?: string
          issue_code?: string | null
          level?: string
          location?: string | null
          position?: number
          store_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "quality_issues_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "data_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quality_issues_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_records: {
        Row: {
          id: string
          import_id: string
          invoice_id: string | null
          line_total: number
          position: number
          product_id: string
          product_name: string | null
          quantity: number
          sale_date: string
          sku: string | null
          source_row: number
          store_id: string
          unit_cost: number | null
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          import_id: string
          invoice_id?: string | null
          line_total: number
          position: number
          product_id: string
          product_name?: string | null
          quantity: number
          sale_date: string
          sku?: string | null
          source_row: number
          store_id: string
          unit_cost?: number | null
          unit_price: number
        }
        Update: {
          id?: string
          import_id?: string
          invoice_id?: string | null
          line_total?: number
          position?: number
          product_id?: string
          product_name?: string | null
          quantity?: number
          sale_date?: string
          sku?: string | null
          source_row?: number
          store_id?: string
          unit_cost?: number | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_records_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "data_imports"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_records_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_records_store_id_fkey"
            columns: ["store_id"]
            isOneToOne: false
            referencedRelation: "stores"
            referencedColumns: ["id"]
          },
        ]
      }
      stores: {
        Row: {
          created_at: string
          id: string
          key_hash: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key_hash: string
          name?: string
        }
        Update: {
          created_at?: string
          id?: string
          key_hash?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
  public: {
    Enums: {},
  },
} as const
