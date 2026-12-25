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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          business_id: string | null
          created_at: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          business_id?: string | null
          created_at?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_activity: {
        Row: {
          action: string
          actor_id: string | null
          actor_label: string | null
          bike_id: string
          business_id: string
          created_at: string
          detail: NonNullable<Json>
          id: string
          kind: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_label?: string | null
          bike_id: string
          business_id: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind: string
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_label?: string | null
          bike_id?: string
          business_id?: string
          created_at?: string
          detail?: NonNullable<Json>
          id?: string
          kind?: string
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "bike_activity_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_activity_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_collections: {
        Row: {
          address_city: string
          address_country: string
          address_postcode: string
          address_street: string
          bike_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          delivery_instructions: string | null
          direction: string
          error_message: string | null
          id: string
          order_id: string | null
          receiver_city: string | null
          receiver_country: string | null
          receiver_email: string | null
          receiver_name: string | null
          receiver_phone: string | null
          receiver_postcode: string | null
          receiver_street: string | null
          retry_count: number | null
          scheduled_date: string | null
          sender_email: string
          sender_name: string
          sender_phone: string
          status: string
          tracking_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address_city: string
          address_country?: string
          address_postcode: string
          address_street: string
          bike_id: string
          business_id?: string
          completed_at?: string | null
          created_at?: string
          delivery_instructions?: string | null
          direction?: string
          error_message?: string | null
          id?: string
          order_id?: string | null
          receiver_city?: string | null
          receiver_country?: string | null
          receiver_email?: string | null
          receiver_name?: string | null
          receiver_phone?: string | null
          receiver_postcode?: string | null
          receiver_street?: string | null
          retry_count?: number | null
          scheduled_date?: string | null
          sender_email: string
          sender_name: string
          sender_phone: string
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          address_city?: string
          address_country?: string
          address_postcode?: string
          address_street?: string
          bike_id?: string
          business_id?: string
          completed_at?: string | null
          created_at?: string
          delivery_instructions?: string | null
          direction?: string
          error_message?: string | null
          id?: string
          order_id?: string | null
          receiver_city?: string | null
          receiver_country?: string | null
          receiver_email?: string | null
          receiver_name?: string | null
          receiver_phone?: string | null
          receiver_postcode?: string | null
          receiver_street?: string | null
          retry_count?: number | null
          scheduled_date?: string | null
          sender_email?: string
          sender_name?: string
          sender_phone?: string
          status?: string
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bike_collections_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_collections_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_component_costs: {
        Row: {
          bike_component_id: string | null
          bike_id: string
          business_id: string
          cost_price: number
          cost_scope: string | null
          created_at: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_component_id?: string | null
          bike_id: string
          business_id?: string
          cost_price: number
          cost_scope?: string | null
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          bike_component_id?: string | null
          bike_id?: string
          business_id?: string
          cost_price?: number
          cost_scope?: string | null
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bike_component_costs_bike_component_id_fkey"
            columns: ["bike_component_id"]
            isOneToOne: true
            referencedRelation: "bike_components"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_component_costs_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_component_costs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_components: {
        Row: {
          attributes: Json | null
          bike_id: string
          brand: string | null
          business_id: string
          component_id: string
          created_at: string
          description: string | null
          id: string
          model: string | null
          mpn: string | null
          notes: string | null
          position: string | null
          slot: string
          spec_frozen: boolean
          spec_overrides: Json | null
          weight_g: number | null
        }
        ComputedFields: never
        Insert: {
          attributes?: Json | null
          bike_id: string
          brand?: string | null
          business_id?: string
          component_id: string
          created_at?: string
          description?: string | null
          id?: string
          model?: string | null
          mpn?: string | null
          notes?: string | null
          position?: string | null
          slot: string
          spec_frozen?: boolean
          spec_overrides?: Json | null
          weight_g?: number | null
        }
        Update: {
          attributes?: Json | null
          bike_id?: string
          brand?: string | null
          business_id?: string
          component_id?: string
          created_at?: string
          description?: string | null
          id?: string
          model?: string | null
          mpn?: string | null
          notes?: string | null
          position?: string | null
          slot?: string
          spec_frozen?: boolean
          spec_overrides?: Json | null
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bike_components_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_components_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_components_component_id_fkey"
            columns: ["component_id"]
            isOneToOne: false
            referencedRelation: "components"
            referencedColumns: ["id"]
          },
        ]
      }
      bike_photos: {
        Row: {
          bike_id: string
          business_id: string | null
          created_at: string
          created_by: string | null
          height: number | null
          id: string
          shot_id: string
          shot_number: number
          skip_reason: string | null
          status: string
          storage_path: string | null
          updated_at: string
          width: number | null
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          shot_id: string
          shot_number: number
          skip_reason?: string | null
          status: string
          storage_path?: string | null
          updated_at?: string
          width?: number | null
        }
        Update: {
          bike_id?: string
          business_id?: string | null
          created_at?: string
          created_by?: string | null
          height?: number | null
          id?: string
          shot_id?: string
          shot_number?: number
          skip_reason?: string | null
          status?: string
          storage_path?: string | null
          updated_at?: string
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bike_photos_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bike_photos_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      bikes: {
        Row: {
          accessories_included: string | null
          acquired_via: string
          asking_price: number | null
          barcode: string | null
          bike_type: string | null
          break_qb_posting_id: string | null
          break_qb_sync_error: string | null
          break_qb_sync_status: string | null
          break_xero_posting_id: string | null
          break_xero_sync_error: string | null
          break_xero_sync_status: string | null
          business_id: string
          catalog_data: Json | null
          catalog_size: string | null
          catalog_source: string | null
          catalog_source_id: string | null
          catalog_synced_at: string | null
          collection_cost: number | null
          colour: string | null
          component_parts_cost: number
          condition: string | null
          condition_notes: string | null
          consigned_on: string | null
          consignor_part_exchange_value: number | null
          consignor_sale_adjustment: number
          created_at: string
          delivery_cost: number | null
          delivery_method: string | null
          description: string | null
          external_owner_id: string | null
          finance_scheme: Database["public"]["Enums"]["finance_scheme"]
          frame_material: string | null
          frame_number: string | null
          fulfillment_type: string
          gender: string | null
          has_accessories: boolean
          has_dropper: boolean
          has_rear_shock: boolean
          has_suspension_fork: boolean
          id: string
          intake_date: string
          investor_id: string | null
          is_demo: boolean
          is_electric: boolean
          is_export: boolean
          listing_description: string | null
          listing_photos: string[]
          make: string
          model: string
          mpn: string | null
          owner_id: string | null
          part_exchange_invoice_id: string | null
          photos: string[] | null
          profit_share_pct: number | null
          purchase_cost: number | null
          purchase_date: string | null
          purchase_price: number | null
          purchase_price_from_components: boolean
          purchase_sync_error: string | null
          purchase_sync_status: string
          purchase_vat_treatment: string | null
          quickbooks_purchase_journal_id: string | null
          reference: string | null
          sale_price: number | null
          serial_number: string | null
          shopify_delist_required_at: string | null
          shopify_handle: string | null
          shopify_manual_listed_at: string | null
          shopify_manual_listed_by: string | null
          shopify_manual_stale: boolean
          size: string | null
          sku: string | null
          sold_at: string | null
          source: Database["public"]["Enums"]["bike_source"]
          spec_values: NonNullable<Json>
          status: Database["public"]["Enums"]["bike_status"]
          storage_bay_id: string | null
          updated_at: string
          weight_kg: number | null
          xero_purchase_journal_id: string | null
          xero_purchase_sync_error: string | null
          xero_purchase_sync_status: string | null
          xero_purchase_vat_journal_id: string | null
          year: number | null
        }
        ComputedFields: never
        Insert: {
          accessories_included?: string | null
          acquired_via?: string
          asking_price?: number | null
          barcode?: string | null
          bike_type?: string | null
          break_qb_posting_id?: string | null
          break_qb_sync_error?: string | null
          break_qb_sync_status?: string | null
          break_xero_posting_id?: string | null
          break_xero_sync_error?: string | null
          break_xero_sync_status?: string | null
          business_id?: string
          catalog_data?: Json | null
          catalog_size?: string | null
          catalog_source?: string | null
          catalog_source_id?: string | null
          catalog_synced_at?: string | null
          collection_cost?: number | null
          colour?: string | null
          component_parts_cost?: number
          condition?: string | null
          condition_notes?: string | null
          consigned_on?: string | null
          consignor_part_exchange_value?: number | null
          consignor_sale_adjustment?: number
          created_at?: string
          delivery_cost?: number | null
          delivery_method?: string | null
          description?: string | null
          external_owner_id?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"]
          frame_material?: string | null
          frame_number?: string | null
          fulfillment_type?: string
          gender?: string | null
          has_accessories?: boolean
          has_dropper?: boolean
          has_rear_shock?: boolean
          has_suspension_fork?: boolean
          id?: string
          intake_date?: string
          investor_id?: string | null
          is_demo?: boolean
          is_electric?: boolean
          is_export?: boolean
          listing_description?: string | null
          listing_photos?: string[]
          make: string
          model: string
          mpn?: string | null
          owner_id?: string | null
          part_exchange_invoice_id?: string | null
          photos?: string[] | null
          profit_share_pct?: number | null
          purchase_cost?: number | null
          purchase_date?: string | null
          purchase_price?: number | null
          purchase_price_from_components?: boolean
          purchase_sync_error?: string | null
          purchase_sync_status?: string
          purchase_vat_treatment?: string | null
          quickbooks_purchase_journal_id?: string | null
          reference?: string | null
          sale_price?: number | null
          serial_number?: string | null
          shopify_delist_required_at?: string | null
          shopify_handle?: string | null
          shopify_manual_listed_at?: string | null
          shopify_manual_listed_by?: string | null
          shopify_manual_stale?: boolean
          size?: string | null
          sku?: string | null
          sold_at?: string | null
          source?: Database["public"]["Enums"]["bike_source"]
          spec_values?: NonNullable<Json>
          status?: Database["public"]["Enums"]["bike_status"]
          storage_bay_id?: string | null
          updated_at?: string
          weight_kg?: number | null
          xero_purchase_journal_id?: string | null
          xero_purchase_sync_error?: string | null
          xero_purchase_sync_status?: string | null
          xero_purchase_vat_journal_id?: string | null
          year?: number | null
        }
        Update: {
          accessories_included?: string | null
          acquired_via?: string
          asking_price?: number | null
          barcode?: string | null
          bike_type?: string | null
          break_qb_posting_id?: string | null
          break_qb_sync_error?: string | null
          break_qb_sync_status?: string | null
          break_xero_posting_id?: string | null
          break_xero_sync_error?: string | null
          break_xero_sync_status?: string | null
          business_id?: string
          catalog_data?: Json | null
          catalog_size?: string | null
          catalog_source?: string | null
          catalog_source_id?: string | null
          catalog_synced_at?: string | null
          collection_cost?: number | null
          colour?: string | null
          component_parts_cost?: number
          condition?: string | null
          condition_notes?: string | null
          consigned_on?: string | null
          consignor_part_exchange_value?: number | null
          consignor_sale_adjustment?: number
          created_at?: string
          delivery_cost?: number | null
          delivery_method?: string | null
          description?: string | null
          external_owner_id?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"]
          frame_material?: string | null
          frame_number?: string | null
          fulfillment_type?: string
          gender?: string | null
          has_accessories?: boolean
          has_dropper?: boolean
          has_rear_shock?: boolean
          has_suspension_fork?: boolean
          id?: string
          intake_date?: string
          investor_id?: string | null
          is_demo?: boolean
          is_electric?: boolean
          is_export?: boolean
          listing_description?: string | null
          listing_photos?: string[]
          make?: string
          model?: string
          mpn?: string | null
          owner_id?: string | null
          part_exchange_invoice_id?: string | null
          photos?: string[] | null
          profit_share_pct?: number | null
          purchase_cost?: number | null
          purchase_date?: string | null
          purchase_price?: number | null
          purchase_price_from_components?: boolean
          purchase_sync_error?: string | null
          purchase_sync_status?: string
          purchase_vat_treatment?: string | null
          quickbooks_purchase_journal_id?: string | null
          reference?: string | null
          sale_price?: number | null
          serial_number?: string | null
          shopify_delist_required_at?: string | null
          shopify_handle?: string | null
          shopify_manual_listed_at?: string | null
          shopify_manual_listed_by?: string | null
          shopify_manual_stale?: boolean
          size?: string | null
          sku?: string | null
          sold_at?: string | null
          source?: Database["public"]["Enums"]["bike_source"]
          spec_values?: NonNullable<Json>
          status?: Database["public"]["Enums"]["bike_status"]
          storage_bay_id?: string | null
          updated_at?: string
          weight_kg?: number | null
          xero_purchase_journal_id?: string | null
          xero_purchase_sync_error?: string | null
          xero_purchase_sync_status?: string | null
          xero_purchase_vat_journal_id?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bikes_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bikes_external_owner_id_fkey"
            columns: ["external_owner_id"]
            isOneToOne: false
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bikes_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "bikes_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bikes_part_exchange_invoice_id_fkey"
            columns: ["part_exchange_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bikes_storage_bay_id_fkey"
            columns: ["storage_bay_id"]
            isOneToOne: false
            referencedRelation: "storage_bays"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author_name: string
          body: string
          cover_image_url: string | null
          created_at: string
          created_by: string | null
          excerpt: string
          id: string
          published_at: string | null
          slug: string
          status: string
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_name?: string
          body?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          excerpt?: string
          id?: string
          published_at?: string | null
          slug: string
          status?: string
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          author_name?: string
          body?: string
          cover_image_url?: string | null
          created_at?: string
          created_by?: string | null
          excerpt?: string
          id?: string
          published_at?: string | null
          slug?: string
          status?: string
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      build_parts: {
        Row: {
          business_id: string
          category: string
          created_at: string
          description: string
          id: string
          order_ref: string | null
          ordered_at: string | null
          qty: number
          quote_id: string
          received_at: string | null
          sort_order: number
          source: string
          status: string
          supplier: string | null
          unit_cost: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          order_ref?: string | null
          ordered_at?: string | null
          qty?: number
          quote_id: string
          received_at?: string | null
          sort_order?: number
          source?: string
          status?: string
          supplier?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          business_id?: string
          category?: string
          created_at?: string
          description?: string
          id?: string
          order_ref?: string | null
          ordered_at?: string | null
          qty?: number
          quote_id?: string
          received_at?: string | null
          sort_order?: number
          source?: string
          status?: string
          supplier?: string | null
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "build_parts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "build_parts_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      business_subscriptions: {
        Row: {
          billing_period: string
          business_id: string
          created_at: string
          currency: string
          current_period_end: string | null
          id: string
          notes: string | null
          plan_name: string
          price: number
          seats: number
          status: string
          trial_ends_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_period?: string
          business_id: string
          created_at?: string
          currency?: string
          current_period_end?: string | null
          id?: string
          notes?: string | null
          plan_name?: string
          price?: number
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Update: {
          billing_period?: string
          business_id?: string
          created_at?: string
          currency?: string
          current_period_end?: string | null
          id?: string
          notes?: string | null
          plan_name?: string
          price?: number
          seats?: number
          status?: string
          trial_ends_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_subscriptions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      businesses: {
        Row: {
          contact_email: string | null
          created_at: string
          id: string
          name: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          contact_email?: string | null
          created_at?: string
          id?: string
          name: string
          status?: string
          updated_at?: string
        }
        Update: {
          contact_email?: string | null
          created_at?: string
          id?: string
          name?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      catalog_bikes: {
        Row: {
          bike_fields: NonNullable<Json>
          bike_type: string | null
          brand: string
          category: string | null
          components: NonNullable<Json>
          created_at: string
          created_by: string | null
          family: string | null
          id: string
          is_ebike: boolean
          model: string
          raw: Json | null
          sizes: NonNullable<Json>
          source: string
          source_id: string
          spec: NonNullable<Json>
          subcategory: string | null
          thumbnail_url: string | null
          updated_at: string
          url: string | null
          use_count: number
          year: number | null
        }
        ComputedFields: never
        Insert: {
          bike_fields?: NonNullable<Json>
          bike_type?: string | null
          brand: string
          category?: string | null
          components?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          family?: string | null
          id?: string
          is_ebike?: boolean
          model: string
          raw?: Json | null
          sizes?: NonNullable<Json>
          source?: string
          source_id: string
          spec?: NonNullable<Json>
          subcategory?: string | null
          thumbnail_url?: string | null
          updated_at?: string
          url?: string | null
          use_count?: number
          year?: number | null
        }
        Update: {
          bike_fields?: NonNullable<Json>
          bike_type?: string | null
          brand?: string
          category?: string | null
          components?: NonNullable<Json>
          created_at?: string
          created_by?: string | null
          family?: string | null
          id?: string
          is_ebike?: boolean
          model?: string
          raw?: Json | null
          sizes?: NonNullable<Json>
          source?: string
          source_id?: string
          spec?: NonNullable<Json>
          subcategory?: string | null
          thumbnail_url?: string | null
          updated_at?: string
          url?: string | null
          use_count?: number
          year?: number | null
        }
        Relationships: []
      }
      component_categories: {
        Row: {
          created_at: string
          id: string
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      components: {
        Row: {
          attributes: NonNullable<Json>
          brand: string
          business_id: string
          category_id: string
          confidence: number | null
          created_at: string
          description: string | null
          id: string
          model: string
          mpn: string | null
          raw_text: string | null
          source: string | null
          updated_at: string
          weight_g: number | null
        }
        ComputedFields: never
        Insert: {
          attributes?: NonNullable<Json>
          brand: string
          business_id?: string
          category_id: string
          confidence?: number | null
          created_at?: string
          description?: string | null
          id?: string
          model: string
          mpn?: string | null
          raw_text?: string | null
          source?: string | null
          updated_at?: string
          weight_g?: number | null
        }
        Update: {
          attributes?: NonNullable<Json>
          brand?: string
          business_id?: string
          category_id?: string
          confidence?: number | null
          created_at?: string
          description?: string | null
          id?: string
          model?: string
          mpn?: string | null
          raw_text?: string | null
          source?: string | null
          updated_at?: string
          weight_g?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "components_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "components_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "component_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      consignment_agreements: {
        Row: {
          agreed_deductions: number
          bike_id: string
          business_id: string
          commission_type: string
          commission_value: number
          created_at: string
          deduction_description: string
          id: string
          owner_id: string
          paid_amount: number | null
          paid_at: string | null
          payout_reference: string | null
          public_update: string
          reserve_price: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          agreed_deductions?: number
          bike_id: string
          business_id?: string
          commission_type?: string
          commission_value?: number
          created_at?: string
          deduction_description?: string
          id?: string
          owner_id: string
          paid_amount?: number | null
          paid_at?: string | null
          payout_reference?: string | null
          public_update?: string
          reserve_price?: number | null
          updated_at?: string
        }
        Update: {
          agreed_deductions?: number
          bike_id?: string
          business_id?: string
          commission_type?: string
          commission_value?: number
          created_at?: string
          deduction_description?: string
          id?: string
          owner_id?: string
          paid_amount?: number | null
          paid_at?: string | null
          payout_reference?: string | null
          public_update?: string
          reserve_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consignment_agreements_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consignment_agreements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consignment_agreements_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
        ]
      }
      consignment_portals: {
        Row: {
          business_id: string
          created_at: string
          enabled: boolean
          id: string
          owner_id: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          owner_id: string
          token?: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          enabled?: boolean
          id?: string
          owner_id?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consignment_portals_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consignment_portals_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: true
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
        ]
      }
      consignor_spec_submissions: {
        Row: {
          bike_id: string
          business_id: string
          created_at: string
          id: string
          items: NonNullable<Json>
          owner_id: string
          reviewed_at: string | null
          status: string
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          owner_id: string
          reviewed_at?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          bike_id?: string
          business_id?: string
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          owner_id?: string
          reviewed_at?: string | null
          status?: string
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "consignor_spec_submissions_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consignor_spec_submissions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consignor_spec_submissions_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
        ]
      }
      cycle_courier_connections: {
        Row: {
          access_token: string | null
          access_token_expires_at: string | null
          account_name: string | null
          business_id: string
          connected_at: string
          created_at: string
          id: string
          last_error: string | null
          refresh_token: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          access_token_expires_at?: string | null
          account_name?: string | null
          business_id?: string
          connected_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          refresh_token?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          access_token?: string | null
          access_token_expires_at?: string | null
          account_name?: string | null
          business_id?: string
          connected_at?: string
          created_at?: string
          id?: string
          last_error?: string | null
          refresh_token?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cycle_courier_connections_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      cycle_courier_oauth_states: {
        Row: {
          business_id: string
          code_verifier: string
          created_at: string
          origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          code_verifier: string
          created_at?: string
          origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          business_id?: string
          code_verifier?: string
          created_at?: string
          origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cycle_courier_oauth_states_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      data_deletion_requests: {
        Row: {
          business_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          reason: string | null
          requested_by: string
          requester_email: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason?: string | null
          requested_by?: string
          requester_email?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          reason?: string | null
          requested_by?: string
          requester_email?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "data_deletion_requests_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      ebay_category_cache: {
        Row: {
          category_id: string
          fetched_at: string
          kind: string
          marketplace_id: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          category_id: string
          fetched_at?: string
          kind: string
          marketplace_id: string
          payload?: NonNullable<Json>
        }
        Update: {
          category_id?: string
          fetched_at?: string
          kind?: string
          marketplace_id?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      ebay_listings: {
        Row: {
          ad_id: string | null
          ad_rate: number | null
          aspect_summary: Json | null
          best_offer_enabled: boolean | null
          bike_id: string
          business_id: string
          category_id: string | null
          condition: string | null
          condition_substituted_from: string | null
          condition_substituted_to: string | null
          created_at: string
          environment: string
          gallery_photo_index: number | null
          id: string
          last_error: string | null
          last_synced_at: string | null
          listing_id: string | null
          listing_url: string | null
          offer_id: string | null
          quantity: number
          sku: string | null
          status: string
          title_override: string | null
          unmapped_aspects: Json | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ad_id?: string | null
          ad_rate?: number | null
          aspect_summary?: Json | null
          best_offer_enabled?: boolean | null
          bike_id: string
          business_id?: string
          category_id?: string | null
          condition?: string | null
          condition_substituted_from?: string | null
          condition_substituted_to?: string | null
          created_at?: string
          environment?: string
          gallery_photo_index?: number | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          listing_id?: string | null
          listing_url?: string | null
          offer_id?: string | null
          quantity?: number
          sku?: string | null
          status?: string
          title_override?: string | null
          unmapped_aspects?: Json | null
          updated_at?: string
        }
        Update: {
          ad_id?: string | null
          ad_rate?: number | null
          aspect_summary?: Json | null
          best_offer_enabled?: boolean | null
          bike_id?: string
          business_id?: string
          category_id?: string | null
          condition?: string | null
          condition_substituted_from?: string | null
          condition_substituted_to?: string | null
          created_at?: string
          environment?: string
          gallery_photo_index?: number | null
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          listing_id?: string | null
          listing_url?: string | null
          offer_id?: string | null
          quantity?: number
          sku?: string | null
          status?: string
          title_override?: string | null
          unmapped_aspects?: Json | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebay_listings_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebay_listings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      ebay_oauth_states: {
        Row: {
          business_id: string
          created_at: string
          environment: string
          origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          environment?: string
          origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          environment?: string
          origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebay_oauth_states_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      ebay_orders: {
        Row: {
          bike_id: string | null
          business_id: string
          buyer_username: string | null
          carrier: string | null
          created_at: string
          currency: string | null
          despatched_at: string | null
          id: string
          invoice_id: string | null
          line_item_id: string | null
          order_id: string
          part_id: string | null
          raw: NonNullable<Json>
          status: string
          total: number | null
          tracking_number: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_id?: string | null
          business_id: string
          buyer_username?: string | null
          carrier?: string | null
          created_at?: string
          currency?: string | null
          despatched_at?: string | null
          id?: string
          invoice_id?: string | null
          line_item_id?: string | null
          order_id: string
          part_id?: string | null
          raw?: NonNullable<Json>
          status?: string
          total?: number | null
          tracking_number?: string | null
          updated_at?: string
        }
        Update: {
          bike_id?: string | null
          business_id?: string
          buyer_username?: string | null
          carrier?: string | null
          created_at?: string
          currency?: string | null
          despatched_at?: string | null
          id?: string
          invoice_id?: string | null
          line_item_id?: string | null
          order_id?: string
          part_id?: string | null
          raw?: NonNullable<Json>
          status?: string
          total?: number | null
          tracking_number?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebay_orders_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebay_orders_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebay_orders_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ebay_orders_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      ebay_price_lookups: {
        Row: {
          business_id: string
          created_at: string
          id: string
          marketplace_id: string
          payload: NonNullable<Json>
          query_key: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          id?: string
          marketplace_id: string
          payload: NonNullable<Json>
          query_key: string
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          marketplace_id?: string
          payload?: NonNullable<Json>
          query_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "ebay_price_lookups_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      external_owners: {
        Row: {
          address: string | null
          business_id: string
          created_at: string
          email: string | null
          id: string
          is_demo: boolean
          name: string
          notes: string | null
          phone: string | null
          preferred_contact: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          business_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_demo?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          preferred_contact?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          business_id?: string
          created_at?: string
          email?: string | null
          id?: string
          is_demo?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          preferred_contact?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "external_owners_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      fulfilment_events: {
        Row: {
          bike_id: string
          business_id: string
          created_at: string
          id: string
          notes: string | null
          performed_by: string
          stage: Database["public"]["Enums"]["fulfilment_stage"]
          timestamp: string
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          performed_by: string
          stage: Database["public"]["Enums"]["fulfilment_stage"]
          timestamp?: string
        }
        Update: {
          bike_id?: string
          business_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          performed_by?: string
          stage?: Database["public"]["Enums"]["fulfilment_stage"]
          timestamp?: string
        }
        Relationships: [
          {
            foreignKeyName: "fulfilment_events_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fulfilment_events_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fulfilment_events_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      historical_parts: {
        Row: {
          barcode: string | null
          brand: string | null
          business_id: string
          catalogue_price: number | null
          category: string | null
          created_at: string
          id: string
          photos: string[]
          sku: string | null
          source_file: string
          source_handle: string
          title: string
          updated_at: string
          variant_key: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          business_id?: string
          catalogue_price?: number | null
          category?: string | null
          created_at?: string
          id?: string
          photos?: string[]
          sku?: string | null
          source_file: string
          source_handle: string
          title: string
          updated_at?: string
          variant_key?: string
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          business_id?: string
          catalogue_price?: number | null
          category?: string | null
          created_at?: string
          id?: string
          photos?: string[]
          sku?: string | null
          source_file?: string
          source_handle?: string
          title?: string
          updated_at?: string
          variant_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "historical_parts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      inspectabike_connections: {
        Row: {
          access_token: string | null
          access_token_expires_at: string | null
          account_name: string | null
          business_id: string
          connected_at: string
          created_at: string
          external_account_id: string | null
          id: string
          last_error: string | null
          refresh_token: string | null
          status: string
          updated_at: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          access_token_expires_at?: string | null
          account_name?: string | null
          business_id: string
          connected_at?: string
          created_at?: string
          external_account_id?: string | null
          id?: string
          last_error?: string | null
          refresh_token?: string | null
          status?: string
          updated_at?: string
          webhook_secret?: string | null
        }
        Update: {
          access_token?: string | null
          access_token_expires_at?: string | null
          account_name?: string | null
          business_id?: string
          connected_at?: string
          created_at?: string
          external_account_id?: string | null
          id?: string
          last_error?: string | null
          refresh_token?: string | null
          status?: string
          updated_at?: string
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "inspectabike_connections_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      inspectabike_oauth_states: {
        Row: {
          business_id: string
          code_verifier: string
          created_at: string
          origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          code_verifier: string
          created_at?: string
          origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          business_id?: string
          code_verifier?: string
          created_at?: string
          origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspectabike_oauth_states_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_faults: {
        Row: {
          bike_id: string
          business_id: string
          component: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          description: string | null
          external_fault_id: string
          id: string
          inspection_id: string
          job_id: string | null
          labour_cost: number
          part_id: string | null
          parts_cost: number
          raw: NonNullable<Json>
          repaired_at: string | null
          severity: string | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string
          component?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          description?: string | null
          external_fault_id: string
          id?: string
          inspection_id: string
          job_id?: string | null
          labour_cost?: number
          part_id?: string | null
          parts_cost?: number
          raw?: NonNullable<Json>
          repaired_at?: string | null
          severity?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          bike_id?: string
          business_id?: string
          component?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          description?: string | null
          external_fault_id?: string
          id?: string
          inspection_id?: string
          job_id?: string | null
          labour_cost?: number
          part_id?: string | null
          parts_cost?: number
          raw?: NonNullable<Json>
          repaired_at?: string | null
          severity?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_faults_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_faults_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_faults_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_faults_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_faults_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      inspections: {
        Row: {
          bike_id: string
          business_id: string
          completed_at: string | null
          created_at: string
          external_inspection_id: string | null
          external_reference: string | null
          has_issues: boolean
          id: string
          inspected_by: string | null
          inspector_name: string | null
          notes: string | null
          overall_grade: number | null
          report_url: string | null
          started_at: string
          status: string
          stolen_status: string | null
          synced_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string
          completed_at?: string | null
          created_at?: string
          external_inspection_id?: string | null
          external_reference?: string | null
          has_issues?: boolean
          id?: string
          inspected_by?: string | null
          inspector_name?: string | null
          notes?: string | null
          overall_grade?: number | null
          report_url?: string | null
          started_at?: string
          status?: string
          stolen_status?: string | null
          synced_at?: string | null
          updated_at?: string
        }
        Update: {
          bike_id?: string
          business_id?: string
          completed_at?: string | null
          created_at?: string
          external_inspection_id?: string | null
          external_reference?: string | null
          has_issues?: boolean
          id?: string
          inspected_by?: string | null
          inspector_name?: string | null
          notes?: string | null
          overall_grade?: number | null
          report_url?: string | null
          started_at?: string
          status?: string
          stolen_status?: string | null
          synced_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspections_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspections_inspected_by_fkey"
            columns: ["inspected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      integration_error_log: {
        Row: {
          created_at: string
          detail: Json | null
          entity_ref: string | null
          id: string
          integration: string
          intuit_tid: string | null
          message: string
          operation: string
          status: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: Json | null
          entity_ref?: string | null
          id?: string
          integration: string
          intuit_tid?: string | null
          message: string
          operation: string
          status?: number | null
        }
        Update: {
          created_at?: string
          detail?: Json | null
          entity_ref?: string | null
          id?: string
          integration?: string
          intuit_tid?: string | null
          message?: string
          operation?: string
          status?: number | null
        }
        Relationships: []
      }
      integrations: {
        Row: {
          api_key: string | null
          business_id: string
          created_at: string
          display_name: string
          id: string
          is_active: boolean
          name: string
          settings: Json | null
          updated_at: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          api_key?: string | null
          business_id: string
          created_at?: string
          display_name: string
          id?: string
          is_active?: boolean
          name: string
          settings?: Json | null
          updated_at?: string
          webhook_secret?: string | null
        }
        Update: {
          api_key?: string | null
          business_id?: string
          created_at?: string
          display_name?: string
          id?: string
          is_active?: boolean
          name?: string
          settings?: Json | null
          updated_at?: string
          webhook_secret?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "integrations_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      investor_accounts: {
        Row: {
          business_id: string
          created_at: string
          id: string
          investor_id: string
          notes: string | null
          opening_balance: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          id?: string
          investor_id: string
          notes?: string | null
          opening_balance?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          investor_id?: string
          notes?: string | null
          opening_balance?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "investor_accounts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_accounts_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "investor_accounts_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      investor_legacy_imports: {
        Row: {
          balance_adjustment: number
          business_id: string
          created_at: string
          created_by: string
          entries: NonNullable<Json>
          fingerprint: string
          id: string
          investor_id: string
          removed_indices: number[]
          source_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          balance_adjustment?: number
          business_id?: string
          created_at?: string
          created_by?: string
          entries: NonNullable<Json>
          fingerprint: string
          id?: string
          investor_id: string
          removed_indices?: number[]
          source_name: string
          updated_at?: string
        }
        Update: {
          balance_adjustment?: number
          business_id?: string
          created_at?: string
          created_by?: string
          entries?: NonNullable<Json>
          fingerprint?: string
          id?: string
          investor_id?: string
          removed_indices?: number[]
          source_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investor_legacy_imports_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_legacy_imports_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      investor_memberships: {
        Row: {
          business_id: string
          created_at: string
          investor_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          investor_id: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          investor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investor_memberships_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_memberships_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      investor_payouts: {
        Row: {
          amount: number
          business_id: string
          created_at: string
          created_by: string
          id: string
          investor_id: string
          note: string | null
          paid_on: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          business_id: string
          created_at?: string
          created_by: string
          id?: string
          investor_id: string
          note?: string | null
          paid_on: string
          updated_at?: string
        }
        Update: {
          amount?: number
          business_id?: string
          created_at?: string
          created_by?: string
          id?: string
          investor_id?: string
          note?: string | null
          paid_on?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "investor_payouts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_payouts_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      investor_status: {
        Row: {
          business_id: string
          created_at: string
          investor_id: string
          is_active: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          investor_id: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          investor_id?: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "investor_status_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investor_status_investor_id_fkey"
            columns: ["investor_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      invoice_counters: {
        Row: {
          business_id: string
          next_number: number
          pad: number
          prefix: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          next_number?: number
          pad?: number
          prefix?: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          next_number?: number
          pad?: number
          prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_counters_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: true
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          bike_id: string | null
          business_id: string
          cancellation_requested_at: string | null
          created_at: string
          customer_id: string | null
          customer_name: string | null
          delivery_charge: number
          delivery_charged_to_customer: boolean
          deposit_amount: number | null
          deposit_received_at: string | null
          due_date: string | null
          external_customer_id: string | null
          finance_scheme: Database["public"]["Enums"]["finance_scheme"] | null
          gross: number
          id: string
          invoice_number: string
          is_demo: boolean
          is_export: boolean
          issued_at: string | null
          job_id: string | null
          net: number
          paid_at: string | null
          part_exchange_bike_id: string | null
          part_exchange_value: number | null
          part_id: string | null
          public_token: string
          quickbooks_invoice_id: string | null
          quickbooks_journal_id: string | null
          sale_gross: number | null
          status: Database["public"]["Enums"]["invoice_status"]
          sync_error: string | null
          sync_status: string
          total: number
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at: string
          vat_rate: number
          xero_invoice_id: string | null
          xero_journal_id: string | null
          xero_sync_error: string | null
          xero_sync_status: string | null
        }
        ComputedFields: never
        Insert: {
          bike_id?: string | null
          business_id?: string
          cancellation_requested_at?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          delivery_charge?: number
          delivery_charged_to_customer?: boolean
          deposit_amount?: number | null
          deposit_received_at?: string | null
          due_date?: string | null
          external_customer_id?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"] | null
          gross: number
          id?: string
          invoice_number: string
          is_demo?: boolean
          is_export?: boolean
          issued_at?: string | null
          job_id?: string | null
          net: number
          paid_at?: string | null
          part_exchange_bike_id?: string | null
          part_exchange_value?: number | null
          part_id?: string | null
          public_token?: string
          quickbooks_invoice_id?: string | null
          quickbooks_journal_id?: string | null
          sale_gross?: number | null
          status?: Database["public"]["Enums"]["invoice_status"]
          sync_error?: string | null
          sync_status?: string
          total: number
          type: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          vat_rate?: number
          xero_invoice_id?: string | null
          xero_journal_id?: string | null
          xero_sync_error?: string | null
          xero_sync_status?: string | null
        }
        Update: {
          bike_id?: string | null
          business_id?: string
          cancellation_requested_at?: string | null
          created_at?: string
          customer_id?: string | null
          customer_name?: string | null
          delivery_charge?: number
          delivery_charged_to_customer?: boolean
          deposit_amount?: number | null
          deposit_received_at?: string | null
          due_date?: string | null
          external_customer_id?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"] | null
          gross?: number
          id?: string
          invoice_number?: string
          is_demo?: boolean
          is_export?: boolean
          issued_at?: string | null
          job_id?: string | null
          net?: number
          paid_at?: string | null
          part_exchange_bike_id?: string | null
          part_exchange_value?: number | null
          part_id?: string | null
          public_token?: string
          quickbooks_invoice_id?: string | null
          quickbooks_journal_id?: string | null
          sale_gross?: number | null
          status?: Database["public"]["Enums"]["invoice_status"]
          sync_error?: string | null
          sync_status?: string
          total?: number
          type?: Database["public"]["Enums"]["invoice_type"]
          updated_at?: string
          vat_rate?: number
          xero_invoice_id?: string | null
          xero_journal_id?: string | null
          xero_sync_error?: string | null
          xero_sync_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_external_customer_id_fkey"
            columns: ["external_customer_id"]
            isOneToOne: false
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_part_exchange_bike_id_fkey"
            columns: ["part_exchange_bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      job_applications: {
        Row: {
          cover_note: string | null
          created_at: string
          cv_path: string | null
          email: string
          id: string
          links: string | null
          name: string
          notes: string | null
          opening_id: string | null
          phone: string | null
          role_title: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_note?: string | null
          created_at?: string
          cv_path?: string | null
          email: string
          id?: string
          links?: string | null
          name: string
          notes?: string | null
          opening_id?: string | null
          phone?: string | null
          role_title: string
          status?: string
          updated_at?: string
        }
        Update: {
          cover_note?: string | null
          created_at?: string
          cv_path?: string | null
          email?: string
          id?: string
          links?: string | null
          name?: string
          notes?: string | null
          opening_id?: string | null
          phone?: string | null
          role_title?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "job_applications_opening_id_fkey"
            columns: ["opening_id"]
            isOneToOne: false
            referencedRelation: "job_openings"
            referencedColumns: ["id"]
          },
        ]
      }
      job_openings: {
        Row: {
          created_at: string
          description: string
          employment_type: string
          id: string
          is_open: boolean
          location: string
          slug: string
          sort_order: number
          summary: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          employment_type?: string
          id?: string
          is_open?: boolean
          location?: string
          slug: string
          sort_order?: number
          summary?: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          employment_type?: string
          id?: string
          is_open?: boolean
          location?: string
          slug?: string
          sort_order?: number
          summary?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          actual_cost: number | null
          assigned_to: string | null
          bike_id: string
          book_minutes: number | null
          business_id: string
          came_clean: boolean
          checklist: Json | null
          completed_at: string | null
          created_at: string
          deferred: boolean
          deferred_at: string | null
          deferred_by: string | null
          deferred_reason: string | null
          description: string | null
          estimated_cost: number | null
          id: string
          inspection_fault_id: string | null
          photos_after: string[] | null
          photos_before: string[] | null
          started_at: string | null
          status: string
          title: string
          type: Database["public"]["Enums"]["job_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_cost?: number | null
          assigned_to?: string | null
          bike_id: string
          book_minutes?: number | null
          business_id?: string
          came_clean?: boolean
          checklist?: Json | null
          completed_at?: string | null
          created_at?: string
          deferred?: boolean
          deferred_at?: string | null
          deferred_by?: string | null
          deferred_reason?: string | null
          description?: string | null
          estimated_cost?: number | null
          id?: string
          inspection_fault_id?: string | null
          photos_after?: string[] | null
          photos_before?: string[] | null
          started_at?: string | null
          status?: string
          title: string
          type: Database["public"]["Enums"]["job_type"]
          updated_at?: string
        }
        Update: {
          actual_cost?: number | null
          assigned_to?: string | null
          bike_id?: string
          book_minutes?: number | null
          business_id?: string
          came_clean?: boolean
          checklist?: Json | null
          completed_at?: string | null
          created_at?: string
          deferred?: boolean
          deferred_at?: string | null
          deferred_by?: string | null
          deferred_reason?: string | null
          description?: string | null
          estimated_cost?: number | null
          id?: string
          inspection_fault_id?: string | null
          photos_after?: string[] | null
          photos_before?: string[] | null
          started_at?: string | null
          status?: string
          title?: string
          type?: Database["public"]["Enums"]["job_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "jobs_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "jobs_inspection_fault_id_fkey"
            columns: ["inspection_fault_id"]
            isOneToOne: false
            referencedRelation: "inspection_faults"
            referencedColumns: ["id"]
          },
        ]
      }
      listing_templates: {
        Row: {
          body: string
          business_id: string
          field_map: NonNullable<Json>
          format: string
          id: string
          platform: string
          title_format: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body?: string
          business_id?: string
          field_map?: NonNullable<Json>
          format?: string
          id?: string
          platform: string
          title_format?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          business_id?: string
          field_map?: NonNullable<Json>
          format?: string
          id?: string
          platform?: string
          title_format?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listing_templates_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      part_stock_movements: {
        Row: {
          business_id: string
          created_at: string
          created_by_name: string | null
          id: string
          movement: string
          part_id: string
          qty_after: number
          qty_change: number
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          created_by_name?: string | null
          id?: string
          movement: string
          part_id: string
          qty_after: number
          qty_change: number
          reason?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by_name?: string | null
          id?: string
          movement?: string
          part_id?: string
          qty_after?: number
          qty_change?: number
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "part_stock_movements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "part_stock_movements_part_id_fkey"
            columns: ["part_id"]
            isOneToOne: false
            referencedRelation: "parts"
            referencedColumns: ["id"]
          },
        ]
      }
      parts: {
        Row: {
          barcode: string | null
          barcode_key: string | null
          bike_id: string | null
          brand: string | null
          business_id: string
          cost_price: number | null
          created_at: string
          description: string
          ebay_category_id: string | null
          ebay_environment: string | null
          ebay_item_id: string | null
          ebay_last_error: string | null
          ebay_listing_status: string | null
          ebay_listing_url: string | null
          ebay_offer_id: string | null
          ebay_sku: string | null
          finance_scheme: Database["public"]["Enums"]["finance_scheme"] | null
          fit_qb_posting_id: string | null
          fit_qb_sync_error: string | null
          fit_qb_sync_status: string | null
          fit_xero_posting_id: string | null
          fit_xero_sync_error: string | null
          fit_xero_sync_status: string | null
          for_sale: boolean
          id: string
          image_url: string | null
          listing_condition: string
          listing_description: string | null
          listing_photos: string[]
          listing_title: string | null
          low_stock_level: number | null
          part_exchange_invoice_id: string | null
          part_number: string | null
          purchase_vat_treatment: string | null
          quantity: number
          quickbooks_purchase_journal_id: string | null
          sale_price: number | null
          shopify_inventory_item_id: string | null
          shopify_last_error: string | null
          shopify_listing_status: string | null
          shopify_product_id: string | null
          shopify_product_url: string | null
          shopify_variant_id: string | null
          stock_status: Database["public"]["Enums"]["stock_status"]
          storage_bay_id: string | null
          stripped_from_bike_id: string | null
          supplier_price_id: string | null
          type: Database["public"]["Enums"]["part_type"]
          updated_at: string
          xero_purchase_journal_id: string | null
          xero_purchase_vat_journal_id: string | null
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          barcode_key?: never
          bike_id?: string | null
          brand?: string | null
          business_id?: string
          cost_price?: number | null
          created_at?: string
          description: string
          ebay_category_id?: string | null
          ebay_environment?: string | null
          ebay_item_id?: string | null
          ebay_last_error?: string | null
          ebay_listing_status?: string | null
          ebay_listing_url?: string | null
          ebay_offer_id?: string | null
          ebay_sku?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"] | null
          fit_qb_posting_id?: string | null
          fit_qb_sync_error?: string | null
          fit_qb_sync_status?: string | null
          fit_xero_posting_id?: string | null
          fit_xero_sync_error?: string | null
          fit_xero_sync_status?: string | null
          for_sale?: boolean
          id?: string
          image_url?: string | null
          listing_condition?: string
          listing_description?: string | null
          listing_photos?: string[]
          listing_title?: string | null
          low_stock_level?: number | null
          part_exchange_invoice_id?: string | null
          part_number?: string | null
          purchase_vat_treatment?: string | null
          quantity?: number
          quickbooks_purchase_journal_id?: string | null
          sale_price?: number | null
          shopify_inventory_item_id?: string | null
          shopify_last_error?: string | null
          shopify_listing_status?: string | null
          shopify_product_id?: string | null
          shopify_product_url?: string | null
          shopify_variant_id?: string | null
          stock_status?: Database["public"]["Enums"]["stock_status"]
          storage_bay_id?: string | null
          stripped_from_bike_id?: string | null
          supplier_price_id?: string | null
          type: Database["public"]["Enums"]["part_type"]
          updated_at?: string
          xero_purchase_journal_id?: string | null
          xero_purchase_vat_journal_id?: string | null
        }
        Update: {
          barcode?: string | null
          barcode_key?: never
          bike_id?: string | null
          brand?: string | null
          business_id?: string
          cost_price?: number | null
          created_at?: string
          description?: string
          ebay_category_id?: string | null
          ebay_environment?: string | null
          ebay_item_id?: string | null
          ebay_last_error?: string | null
          ebay_listing_status?: string | null
          ebay_listing_url?: string | null
          ebay_offer_id?: string | null
          ebay_sku?: string | null
          finance_scheme?: Database["public"]["Enums"]["finance_scheme"] | null
          fit_qb_posting_id?: string | null
          fit_qb_sync_error?: string | null
          fit_qb_sync_status?: string | null
          fit_xero_posting_id?: string | null
          fit_xero_sync_error?: string | null
          fit_xero_sync_status?: string | null
          for_sale?: boolean
          id?: string
          image_url?: string | null
          listing_condition?: string
          listing_description?: string | null
          listing_photos?: string[]
          listing_title?: string | null
          low_stock_level?: number | null
          part_exchange_invoice_id?: string | null
          part_number?: string | null
          purchase_vat_treatment?: string | null
          quantity?: number
          quickbooks_purchase_journal_id?: string | null
          sale_price?: number | null
          shopify_inventory_item_id?: string | null
          shopify_last_error?: string | null
          shopify_listing_status?: string | null
          shopify_product_id?: string | null
          shopify_product_url?: string | null
          shopify_variant_id?: string | null
          stock_status?: Database["public"]["Enums"]["stock_status"]
          storage_bay_id?: string | null
          stripped_from_bike_id?: string | null
          supplier_price_id?: string | null
          type?: Database["public"]["Enums"]["part_type"]
          updated_at?: string
          xero_purchase_journal_id?: string | null
          xero_purchase_vat_journal_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parts_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_part_exchange_invoice_id_fkey"
            columns: ["part_exchange_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_storage_bay_id_fkey"
            columns: ["storage_bay_id"]
            isOneToOne: false
            referencedRelation: "storage_bays"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_stripped_from_bike_id_fkey"
            columns: ["stripped_from_bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_supplier_price_id_fkey"
            columns: ["supplier_price_id"]
            isOneToOne: false
            referencedRelation: "parts_supplier_prices"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_supplier_import_rows: {
        Row: {
          barcode: string | null
          brand: string | null
          category: string | null
          image_url: string | null
          import_id: string
          name: string
          price_breaks: Json | null
          product_code: string
          srp: number | null
          stock: string | null
          trade_price: number
          vat_exempt: boolean
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          category?: string | null
          image_url?: string | null
          import_id: string
          name: string
          price_breaks?: Json | null
          product_code: string
          srp?: number | null
          stock?: string | null
          trade_price: number
          vat_exempt?: boolean
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          category?: string | null
          image_url?: string | null
          import_id?: string
          name?: string
          price_breaks?: Json | null
          product_code?: string
          srp?: number | null
          stock?: string | null
          trade_price?: number
          vat_exempt?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "parts_supplier_import_rows_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "parts_supplier_imports"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_supplier_imports: {
        Row: {
          business_id: string
          changed_count: number | null
          column_map: Json | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delisted_count: number | null
          expected_rows: number
          file_name: string | null
          finished_at: string | null
          id: string
          new_count: number | null
          price_only: boolean
          row_count: number | null
          status: string
          supplier_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          changed_count?: number | null
          column_map?: Json | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delisted_count?: number | null
          expected_rows: number
          file_name?: string | null
          finished_at?: string | null
          id?: string
          new_count?: number | null
          price_only?: boolean
          row_count?: number | null
          status?: string
          supplier_id: string
        }
        Update: {
          business_id?: string
          changed_count?: number | null
          column_map?: Json | null
          created_at?: string
          created_by?: string | null
          created_by_name?: string | null
          delisted_count?: number | null
          expected_rows?: number
          file_name?: string | null
          finished_at?: string | null
          id?: string
          new_count?: number | null
          price_only?: boolean
          row_count?: number | null
          status?: string
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_supplier_imports_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_supplier_imports_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parts_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_supplier_part_details: {
        Row: {
          business_id: string
          details: NonNullable<Json>
          product_code: string
          supplier_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          details: NonNullable<Json>
          product_code: string
          supplier_id: string
          updated_at?: string
        }
        Update: {
          business_id?: string
          details?: NonNullable<Json>
          product_code?: string
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_supplier_part_details_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_supplier_part_details_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parts_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_supplier_prices: {
        Row: {
          barcode: string | null
          barcode_key: string | null
          brand: string | null
          business_id: string
          category: string | null
          code_key: string | null
          created_at: string
          delisted_at: string | null
          id: string
          image_url: string | null
          name: string
          price_breaks: Json | null
          product_code: string
          search_text: string | null
          srp: number | null
          stock: string | null
          supplier_id: string
          trade_price: number
          updated_at: string
          vat_exempt: boolean
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          barcode_key?: never
          brand?: string | null
          business_id: string
          category?: string | null
          code_key?: never
          created_at?: string
          delisted_at?: string | null
          id?: string
          image_url?: string | null
          name: string
          price_breaks?: Json | null
          product_code: string
          search_text?: never
          srp?: number | null
          stock?: string | null
          supplier_id: string
          trade_price: number
          updated_at?: string
          vat_exempt?: boolean
        }
        Update: {
          barcode?: string | null
          barcode_key?: never
          brand?: string | null
          business_id?: string
          category?: string | null
          code_key?: never
          created_at?: string
          delisted_at?: string | null
          id?: string
          image_url?: string | null
          name?: string
          price_breaks?: Json | null
          product_code?: string
          search_text?: never
          srp?: number | null
          stock?: string | null
          supplier_id?: string
          trade_price?: number
          updated_at?: string
          vat_exempt?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "parts_supplier_prices_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parts_supplier_prices_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "parts_suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      parts_suppliers: {
        Row: {
          account_code: string | null
          archived_at: string | null
          business_id: string
          column_map: Json | null
          created_at: string
          id: string
          image_base_url: string | null
          last_import_at: string | null
          last_import_file: string | null
          last_import_rows: number | null
          name: string
          price_column_map: Json | null
          srp_includes_vat: boolean
          trade_includes_vat: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_code?: string | null
          archived_at?: string | null
          business_id: string
          column_map?: Json | null
          created_at?: string
          id?: string
          image_base_url?: string | null
          last_import_at?: string | null
          last_import_file?: string | null
          last_import_rows?: number | null
          name: string
          price_column_map?: Json | null
          srp_includes_vat?: boolean
          trade_includes_vat?: boolean
          updated_at?: string
        }
        Update: {
          account_code?: string | null
          archived_at?: string | null
          business_id?: string
          column_map?: Json | null
          created_at?: string
          id?: string
          image_base_url?: string | null
          last_import_at?: string | null
          last_import_file?: string | null
          last_import_rows?: number | null
          name?: string
          price_column_map?: Json | null
          srp_includes_vat?: boolean
          trade_includes_vat?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parts_suppliers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      password_reset_attempts: {
        Row: {
          created_at: string
          email_hash: string
          id: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email_hash: string
          id?: number
        }
        Update: {
          created_at?: string
          email_hash?: string
          id?: number
        }
        Relationships: []
      }
      platform_alert_log: {
        Row: {
          alert_key: string
          sent_at: string
        }
        ComputedFields: never
        Insert: {
          alert_key: string
          sent_at?: string
        }
        Update: {
          alert_key?: string
          sent_at?: string
        }
        Relationships: []
      }
      platform_alert_settings: {
        Row: {
          dealer_signup: boolean
          deletion_request: boolean
          id: boolean
          system_errors: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          dealer_signup?: boolean
          deletion_request?: boolean
          id?: boolean
          system_errors?: boolean
          updated_at?: string
        }
        Update: {
          dealer_signup?: boolean
          deletion_request?: boolean
          id?: boolean
          system_errors?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          business_id: string
          created_at: string
          deleted_at: string | null
          email: string
          id: string
          name: string
          role: Database["public"]["Enums"]["user_role"]
          shift_minutes: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          deleted_at?: string | null
          email: string
          id?: string
          name: string
          role?: Database["public"]["Enums"]["user_role"]
          shift_minutes?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          deleted_at?: string | null
          email?: string
          id?: string
          name?: string
          role?: Database["public"]["Enums"]["user_role"]
          shift_minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      public_bike_search_cache: {
        Row: {
          created_at: string
          query: string
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          query: string
          result: NonNullable<Json>
        }
        Update: {
          created_at?: string
          query?: string
          result?: NonNullable<Json>
        }
        Relationships: []
      }
      public_bike_search_usage: {
        Row: {
          bucket: string
          count: number
          key: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          count?: number
          key: string
        }
        Update: {
          bucket?: string
          count?: number
          key?: string
        }
        Relationships: []
      }
      quote_versions: {
        Row: {
          business_id: string
          id: string
          name: string
          notes: string | null
          quote_id: string
          rows: NonNullable<Json>
          sale_price: number
          saved_at: string
          saved_by: string | null
          total_cost: number
          vat_scheme: string
          version: number
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          id?: string
          name: string
          notes?: string | null
          quote_id: string
          rows?: NonNullable<Json>
          sale_price?: number
          saved_at?: string
          saved_by?: string | null
          total_cost?: number
          vat_scheme?: string
          version: number
        }
        Update: {
          business_id?: string
          id?: string
          name?: string
          notes?: string | null
          quote_id?: string
          rows?: NonNullable<Json>
          sale_price?: number
          saved_at?: string
          saved_by?: string | null
          total_cost?: number
          vat_scheme?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_versions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_versions_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quotes"
            referencedColumns: ["id"]
          },
        ]
      }
      quotes: {
        Row: {
          accepted_at: string | null
          bike_id: string | null
          build_status: string
          business_id: string
          created_at: string
          created_by: string | null
          current_version: number
          customer_email: string | null
          customer_id: string | null
          customer_name: string | null
          id: string
          name: string
          notes: string | null
          rows: NonNullable<Json>
          sale_price: number
          total_cost: number
          updated_at: string
          vat_scheme: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          bike_id?: string | null
          build_status?: string
          business_id?: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          name: string
          notes?: string | null
          rows?: NonNullable<Json>
          sale_price?: number
          total_cost?: number
          updated_at?: string
          vat_scheme?: string
        }
        Update: {
          accepted_at?: string | null
          bike_id?: string | null
          build_status?: string
          business_id?: string
          created_at?: string
          created_by?: string | null
          current_version?: number
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string | null
          id?: string
          name?: string
          notes?: string | null
          rows?: NonNullable<Json>
          sale_price?: number
          total_cost?: number
          updated_at?: string
          vat_scheme?: string
        }
        Relationships: [
          {
            foreignKeyName: "quotes_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "external_owners"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_drafts: {
        Row: {
          bike_id: string
          business_id: string
          created_at: string
          created_by: string | null
          id: string
          payload: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          bike_id?: string
          business_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_drafts_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_drafts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      scheduler_token: {
        Row: {
          id: number
          token: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          token: string
        }
        Update: {
          id?: number
          token?: string
        }
        Relationships: []
      }
      shopify_compliance_events: {
        Row: {
          created_at: string
          handled_at: string
          id: string
          outcome: string | null
          payload_summary: NonNullable<Json>
          shop_domain: string | null
          topic: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handled_at?: string
          id?: string
          outcome?: string | null
          payload_summary?: NonNullable<Json>
          shop_domain?: string | null
          topic: string
        }
        Update: {
          created_at?: string
          handled_at?: string
          id?: string
          outcome?: string | null
          payload_summary?: NonNullable<Json>
          shop_domain?: string | null
          topic?: string
        }
        Relationships: []
      }
      shopify_listings: {
        Row: {
          bike_id: string
          business_id: string
          created_at: string
          id: string
          inventory_item_id: string | null
          last_error: string | null
          last_synced_at: string | null
          location_id: string | null
          managed_tags: string[] | null
          product_id: string | null
          product_url: string | null
          quantity: number
          shop_domain: string | null
          status: string
          updated_at: string
          variant_id: string | null
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id?: string
          created_at?: string
          id?: string
          inventory_item_id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          location_id?: string | null
          managed_tags?: string[] | null
          product_id?: string | null
          product_url?: string | null
          quantity?: number
          shop_domain?: string | null
          status?: string
          updated_at?: string
          variant_id?: string | null
        }
        Update: {
          bike_id?: string
          business_id?: string
          created_at?: string
          id?: string
          inventory_item_id?: string | null
          last_error?: string | null
          last_synced_at?: string | null
          location_id?: string | null
          managed_tags?: string[] | null
          product_id?: string | null
          product_url?: string | null
          quantity?: number
          shop_domain?: string | null
          status?: string
          updated_at?: string
          variant_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopify_listings_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopify_listings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      shopify_oauth_states: {
        Row: {
          created_at: string
          pending: Json | null
          shop: string
          state: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pending?: Json | null
          shop: string
          state: string
        }
        Update: {
          created_at?: string
          pending?: Json | null
          shop?: string
          state?: string
        }
        Relationships: []
      }
      slot_categories: {
        Row: {
          category_slug: string
          label: string
          position: string | null
          slot: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          category_slug: string
          label: string
          position?: string | null
          slot: string
          sort_order?: number
        }
        Update: {
          category_slug?: string
          label?: string
          position?: string | null
          slot?: string
          sort_order?: number
        }
        Relationships: []
      }
      social_post_checklist: {
        Row: {
          business_id: string
          done: boolean
          done_at: string | null
          done_by: string | null
          id: string
          item: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          item: string
          post_id: string
        }
        Update: {
          business_id?: string
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          item?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_checklist_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_checklist_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_metrics: {
        Row: {
          business_id: string
          comments: number
          id: string
          likes: number
          platform: string
          post_id: string
          recorded_at: string
          recorded_by: string | null
          saves: number
          shares: number
          views: number
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          comments?: number
          id?: string
          likes?: number
          platform: string
          post_id: string
          recorded_at?: string
          recorded_by?: string | null
          saves?: number
          shares?: number
          views?: number
        }
        Update: {
          business_id?: string
          comments?: number
          id?: string
          likes?: number
          platform?: string
          post_id?: string
          recorded_at?: string
          recorded_by?: string | null
          saves?: number
          shares?: number
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "social_post_metrics_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_metrics_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_scores: {
        Row: {
          business_id: string
          cta_score: number | null
          hook_score: number | null
          id: string
          notes: string | null
          overall_score: number | null
          post_id: string
          production_score: number | null
          retention_score: number | null
          scored_at: string
          scored_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          cta_score?: number | null
          hook_score?: number | null
          id?: string
          notes?: string | null
          overall_score?: never
          post_id: string
          production_score?: number | null
          retention_score?: number | null
          scored_at?: string
          scored_by?: string | null
        }
        Update: {
          business_id?: string
          cta_score?: number | null
          hook_score?: number | null
          id?: string
          notes?: string | null
          overall_score?: never
          post_id?: string
          production_score?: number | null
          retention_score?: number | null
          scored_at?: string
          scored_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_post_scores_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_scores_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          assigned_to: string | null
          business_id: string
          caption: string
          created_at: string
          created_by: string | null
          hashtags: string[]
          hook: string | null
          id: string
          platforms: string[]
          posted_at: string | null
          scheduled_at: string | null
          script_id: string | null
          status: string
          thumbnail_url: string | null
          title: string
          updated_at: string
          vehicle_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          business_id?: string
          caption?: string
          created_at?: string
          created_by?: string | null
          hashtags?: string[]
          hook?: string | null
          id?: string
          platforms?: string[]
          posted_at?: string | null
          scheduled_at?: string | null
          script_id?: string | null
          status?: string
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          vehicle_id?: string | null
          video_url?: string | null
        }
        Update: {
          assigned_to?: string | null
          business_id?: string
          caption?: string
          created_at?: string
          created_by?: string | null
          hashtags?: string[]
          hook?: string | null
          id?: string
          platforms?: string[]
          posted_at?: string | null
          scheduled_at?: string | null
          script_id?: string | null
          status?: string
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          vehicle_id?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "social_posts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_script_id_fkey"
            columns: ["script_id"]
            isOneToOne: false
            referencedRelation: "social_scripts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_posts_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
        ]
      }
      social_scripts: {
        Row: {
          body: string
          business_id: string
          category: string
          created_at: string
          created_by: string | null
          id: string
          is_template: boolean
          name: string
          updated_at: string
          variables: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          body?: string
          business_id?: string
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_template?: boolean
          name: string
          updated_at?: string
          variables?: NonNullable<Json>
        }
        Update: {
          body?: string
          business_id?: string
          category?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_template?: boolean
          name?: string
          updated_at?: string
          variables?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "social_scripts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      squarespace_listings: {
        Row: {
          bike_id: string
          business_id: string
          created_at: string
          id: string
          last_error: string | null
          last_synced_at: string | null
          product_id: string | null
          status: string
          updated_at: string
          url: string | null
          variant_id: string | null
          website_id: string | null
        }
        ComputedFields: never
        Insert: {
          bike_id: string
          business_id: string
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
          url?: string | null
          variant_id?: string | null
          website_id?: string | null
        }
        Update: {
          bike_id?: string
          business_id?: string
          created_at?: string
          id?: string
          last_error?: string | null
          last_synced_at?: string | null
          product_id?: string | null
          status?: string
          updated_at?: string
          url?: string | null
          variant_id?: string | null
          website_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "squarespace_listings_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: true
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "squarespace_listings_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      squarespace_oauth_states: {
        Row: {
          business_id: string
          created_at: string
          return_origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          return_origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          return_origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "squarespace_oauth_states_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_roles: {
        Row: {
          business_id: string | null
          created_at: string
          id: string
          profile_id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          id?: string
          profile_id: string
          role: Database["public"]["Enums"]["user_role"]
        }
        Update: {
          business_id?: string | null
          created_at?: string
          id?: string
          profile_id?: string
          role?: Database["public"]["Enums"]["user_role"]
        }
        Relationships: [
          {
            foreignKeyName: "staff_roles_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_roles_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      storage_bays: {
        Row: {
          business_id: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          sort_order: number
          updated_at: string
          zone: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
          zone?: string | null
        }
        Update: {
          business_id?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          sort_order?: number
          updated_at?: string
          zone?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "storage_bays_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      super_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      support_ticket_replies: {
        Row: {
          body: string
          id: string
          sent_at: string
          sent_by: string | null
          sent_by_name: string | null
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          sent_by_name?: string | null
          ticket_id: string
        }
        Update: {
          body?: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          sent_by_name?: string | null
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_ticket_replies_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          company: string | null
          created_at: string
          email: string
          id: string
          message: string
          name: string
          source: string
          status: string
          subject: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          email: string
          id?: string
          message: string
          name: string
          source?: string
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          company?: string | null
          created_at?: string
          email?: string
          id?: string
          message?: string
          name?: string
          source?: string
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: []
      }
      sync_failure_alerts: {
        Row: {
          alert_key: string
          business_id: string
          first_alerted_at: string
          id: string
          last_reminded_at: string | null
        }
        ComputedFields: never
        Insert: {
          alert_key: string
          business_id: string
          first_alerted_at?: string
          id?: string
          last_reminded_at?: string | null
        }
        Update: {
          alert_key?: string
          business_id?: string
          first_alerted_at?: string
          id?: string
          last_reminded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sync_failure_alerts_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      system_error_logs: {
        Row: {
          business_id: string | null
          created_at: string
          detail: Json | null
          id: string
          message: string
          severity: string
          source: string
          url: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          business_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: string
          message: string
          severity?: string
          source?: string
          url?: string | null
          user_id?: string | null
        }
        Update: {
          business_id?: string | null
          created_at?: string
          detail?: Json | null
          id?: string
          message?: string
          severity?: string
          source?: string
          url?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "system_error_logs_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      task_time_entries: {
        Row: {
          adjust_reason: string | null
          adjusted_by: string | null
          bike_id: string | null
          book_minutes: number
          business_id: string
          completed_at: string
          created_at: string
          id: string
          job_id: string | null
          label: string | null
          profile_id: string
          source: string
          task_type: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adjust_reason?: string | null
          adjusted_by?: string | null
          bike_id?: string | null
          book_minutes: number
          business_id: string
          completed_at?: string
          created_at?: string
          id?: string
          job_id?: string | null
          label?: string | null
          profile_id: string
          source?: string
          task_type: string
          updated_at?: string
        }
        Update: {
          adjust_reason?: string | null
          adjusted_by?: string | null
          bike_id?: string | null
          book_minutes?: number
          business_id?: string
          completed_at?: string
          created_at?: string
          id?: string
          job_id?: string | null
          label?: string | null
          profile_id?: string
          source?: string
          task_type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_time_entries_adjusted_by_fkey"
            columns: ["adjusted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_job_id_fkey"
            columns: ["job_id"]
            isOneToOne: false
            referencedRelation: "jobs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_time_entries_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      typeform_forms: {
        Row: {
          business_id: string
          created_at: string
          enabled: boolean
          field_map: NonNullable<Json>
          form_id: string
          id: string
          title: string
          updated_at: string
          webhook_tag: string
        }
        ComputedFields: never
        Insert: {
          business_id?: string
          created_at?: string
          enabled?: boolean
          field_map?: NonNullable<Json>
          form_id: string
          id?: string
          title: string
          updated_at?: string
          webhook_tag?: string
        }
        Update: {
          business_id?: string
          created_at?: string
          enabled?: boolean
          field_map?: NonNullable<Json>
          form_id?: string
          id?: string
          title?: string
          updated_at?: string
          webhook_tag?: string
        }
        Relationships: [
          {
            foreignKeyName: "typeform_forms_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
      typeform_submissions: {
        Row: {
          asking_price: number | null
          bike_id: string | null
          bike_make: string | null
          bike_model: string | null
          bike_year: number | null
          business_id: string
          created_at: string
          customer_email: string | null
          customer_name: string | null
          customer_phone: string | null
          form_id: string
          frame_number: string | null
          id: string
          notes: string | null
          photo_urls: string[]
          postcode: string | null
          raw_payload: NonNullable<Json>
          response_id: string
          reviewed_by: string | null
          status: string
          submission_type: string | null
          submitted_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asking_price?: number | null
          bike_id?: string | null
          bike_make?: string | null
          bike_model?: string | null
          bike_year?: number | null
          business_id?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          form_id: string
          frame_number?: string | null
          id?: string
          notes?: string | null
          photo_urls?: string[]
          postcode?: string | null
          raw_payload: NonNullable<Json>
          response_id: string
          reviewed_by?: string | null
          status?: string
          submission_type?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Update: {
          asking_price?: number | null
          bike_id?: string | null
          bike_make?: string | null
          bike_model?: string | null
          bike_year?: number | null
          business_id?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          form_id?: string
          frame_number?: string | null
          id?: string
          notes?: string | null
          photo_urls?: string[]
          postcode?: string | null
          raw_payload?: NonNullable<Json>
          response_id?: string
          reviewed_by?: string | null
          status?: string
          submission_type?: string | null
          submitted_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "typeform_submissions_bike_id_fkey"
            columns: ["bike_id"]
            isOneToOne: false
            referencedRelation: "bikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "typeform_submissions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "typeform_submissions_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      xero_oauth_states: {
        Row: {
          business_id: string
          created_at: string
          origin: string | null
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          origin?: string | null
          state: string
          user_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          origin?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "xero_oauth_states_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _log_bike: {
        Args: {
          _action: string
          _bike: string
          _detail: Json
          _kind: string
          _summary: string
        }
        Returns: undefined
      }
      _parts_biz: { Args: Record<PropertyKey, never>; Returns: string }
      _parts_can_manage_suppliers: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      _parts_can_stock: { Args: Record<PropertyKey, never>; Returns: boolean }
      _parts_sees_money: { Args: Record<PropertyKey, never>; Returns: boolean }
      _parts_supplier_customer_price: {
        Args: {
          p_exempt: boolean
          p_srp: number
          p_srp_inc: boolean
          p_trade: number
          p_trade_inc: boolean
        }
        Returns: number
      }
      _parts_supplier_import_check: {
        Args: { p_import: string }
        Returns: {
          business_id: string
          changed_count: number | null
          column_map: Json | null
          created_at: string
          created_by: string | null
          created_by_name: string | null
          delisted_count: number | null
          expected_rows: number
          file_name: string | null
          finished_at: string | null
          id: string
          new_count: number | null
          price_only: boolean
          row_count: number | null
          status: string
          supplier_id: string
        }
        SetofOptions: {
          from: "*"
          to: "parts_supplier_imports"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _parts_supplier_import_counts: {
        Args: { p_import: string; p_supplier: string }
        Returns: Json
      }
      _parts_supplier_stock_out: { Args: { p_stock: string }; Returns: boolean }
      _strip_to_stock: {
        Args: {
          _bike: string
          _brand: string
          _credit_desc: string
          _inv_desc: string
          _mpn: string
          _value: number
        }
        Returns: string
      }
      admin_dealership_stats: {
        Args: { _from?: string; _to?: string }
        Returns: {
          bikes_added: number
          bikes_in_stock: number
          bikes_sold: number
          bikes_total: number
          billing_period: string
          business_id: string
          business_name: string
          contact_email: string
          created_at: string
          jobs_completed: number
          last_activity: string
          plan_name: string
          price: number
          sale_value: number
          status: string
          subscription_status: string
          users_count: number
        }[]
      }
      admin_integration_health: {
        Args: Record<PropertyKey, never>
        Returns: {
          business_id: string
          business_name: string
          connected: boolean
          integration: string
          last_error: string
          status: string
        }[]
      }
      admin_platform_overview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      allocate_bike_to_investor: {
        Args: {
          _bike_id: string
          _investor_id: string
          _profit_share_pct: number
        }
        Returns: {
          accessories_included: string | null
          acquired_via: string
          asking_price: number | null
          barcode: string | null
          bike_type: string | null
          break_qb_posting_id: string | null
          break_qb_sync_error: string | null
          break_qb_sync_status: string | null
          break_xero_posting_id: string | null
          break_xero_sync_error: string | null
          break_xero_sync_status: string | null
          business_id: string
          catalog_data: Json | null
          catalog_size: string | null
          catalog_source: string | null
          catalog_source_id: string | null
          catalog_synced_at: string | null
          collection_cost: number | null
          colour: string | null
          component_parts_cost: number
          condition: string | null
          condition_notes: string | null
          consigned_on: string | null
          consignor_part_exchange_value: number | null
          consignor_sale_adjustment: number
          created_at: string
          delivery_cost: number | null
          delivery_method: string | null
          description: string | null
          external_owner_id: string | null
          finance_scheme: Database["public"]["Enums"]["finance_scheme"]
          frame_material: string | null
          frame_number: string | null
          fulfillment_type: string
          gender: string | null
          has_accessories: boolean
          has_dropper: boolean
          has_rear_shock: boolean
          has_suspension_fork: boolean
          id: string
          intake_date: string
          investor_id: string | null
          is_demo: boolean
          is_electric: boolean
          is_export: boolean
          listing_description: string | null
          listing_photos: string[]
          make: string
          model: string
          mpn: string | null
          owner_id: string | null
          part_exchange_invoice_id: string | null
          photos: string[] | null
          profit_share_pct: number | null
          purchase_cost: number | null
          purchase_date: string | null
          purchase_price: number | null
          purchase_price_from_components: boolean
          purchase_sync_error: string | null
          purchase_sync_status: string
          purchase_vat_treatment: string | null
          quickbooks_purchase_journal_id: string | null
          reference: string | null
          sale_price: number | null
          serial_number: string | null
          shopify_delist_required_at: string | null
          shopify_handle: string | null
          shopify_manual_listed_at: string | null
          shopify_manual_listed_by: string | null
          shopify_manual_stale: boolean
          size: string | null
          sku: string | null
          sold_at: string | null
          source: Database["public"]["Enums"]["bike_source"]
          spec_values: NonNullable<Json>
          status: Database["public"]["Enums"]["bike_status"]
          storage_bay_id: string | null
          updated_at: string
          weight_kg: number | null
          xero_purchase_journal_id: string | null
          xero_purchase_sync_error: string | null
          xero_purchase_sync_status: string | null
          xero_purchase_vat_journal_id: string | null
          year: number | null
        }
        SetofOptions: {
          from: "*"
          to: "bikes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      bike_reference_lock_reason: {
        Args: { _bike_id: string; _manual: string; _status: string }
        Returns: string
      }
      book_minutes_for: {
        Args: { _business: string; _task: string }
        Returns: number
      }
      break_bike: { Args: { _bike_id: string; _items: Json }; Returns: Json }
      bump_catalog_use: { Args: { _id: string }; Returns: undefined }
      cancel_invoice_state: {
        Args: { p_actor: string; p_finish?: boolean; p_invoice: string }
        Returns: Json
      }
      change_bike_stage: {
        Args: {
          _action?: string
          _bike_id: string
          _fulfilment_note?: string
          _note?: string
          _override_reason?: string
          _photos?: string[]
          _status: string
          _summary?: string
        }
        Returns: Json
      }
      consignment_cost_price: {
        Args: {
          _asking: number
          _collection: number
          _commission_type: string
          _commission_value: number
          _delivery: number
          _labour: number
          _parts: number
        }
        Returns: number
      }
      current_business_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_business_status: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      dealership_investors: {
        Args: Record<PropertyKey, never>
        Returns: {
          email: string
          name: string
          user_id: string
        }[]
      }
      delete_stock_part: { Args: { p_part: string }; Returns: undefined }
      enqueue_invoice_price_sync: {
        Args: { _invoice: string }
        Returns: undefined
      }
      fit_stock_groupset: { Args: { p: Json }; Returns: Json }
      fit_stock_part: { Args: { p: Json }; Returns: Json }
      generate_bike_reference:
        | {
            Args: { _bike_id: string; _make: string; _serial: string }
            Returns: string
          }
        | {
            Args: {
              _bike_id: string
              _business_id: string
              _make: string
              _serial: string
            }
            Returns: string
          }
      get_current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_integration_settings: { Args: { _name: string }; Returns: Json }
      has_any_role: {
        Args: { roles: Database["public"]["Enums"]["user_role"][] }
        Returns: boolean
      }
      has_role: {
        Args: { required_role: Database["public"]["Enums"]["user_role"] }
        Returns: boolean
      }
      import_historical_parts: {
        Args: { p_file: string; p_rows: Json }
        Returns: number
      }
      import_investor_legacy: {
        Args: {
          _balance_adjustment?: number
          _entries: Json
          _investor_id: string
          _opening_balance?: number
          _source_name: string
        }
        Returns: string
      }
      import_shopify_handles: { Args: { _handles: Json }; Returns: Json }
      invoice_reprice_totals: {
        Args: {
          _delivery: number
          _export: boolean
          _margin: boolean
          _part_exchange: number
          _registered: boolean
          _sale: number
          _vat_rate: number
        }
        Returns: {
          gross: number
          net: number
          sale_gross: number
          total: number
        }[]
      }
      is_investor_for_bike: { Args: { _bike_id: string }; Returns: boolean }
      is_super_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      link_bike_components: {
        Args: { _bike_id: string; _components: Json }
        Returns: Json
      }
      manage_investor_bike: {
        Args: {
          _action: string
          _bike_id: string
          _expected_share?: number
          _investor_id: string
          _profit_share_pct?: number
        }
        Returns: {
          accessories_included: string | null
          acquired_via: string
          asking_price: number | null
          barcode: string | null
          bike_type: string | null
          break_qb_posting_id: string | null
          break_qb_sync_error: string | null
          break_qb_sync_status: string | null
          break_xero_posting_id: string | null
          break_xero_sync_error: string | null
          break_xero_sync_status: string | null
          business_id: string
          catalog_data: Json | null
          catalog_size: string | null
          catalog_source: string | null
          catalog_source_id: string | null
          catalog_synced_at: string | null
          collection_cost: number | null
          colour: string | null
          component_parts_cost: number
          condition: string | null
          condition_notes: string | null
          consigned_on: string | null
          consignor_part_exchange_value: number | null
          consignor_sale_adjustment: number
          created_at: string
          delivery_cost: number | null
          delivery_method: string | null
          description: string | null
          external_owner_id: string | null
          finance_scheme: Database["public"]["Enums"]["finance_scheme"]
          frame_material: string | null
          frame_number: string | null
          fulfillment_type: string
          gender: string | null
          has_accessories: boolean
          has_dropper: boolean
          has_rear_shock: boolean
          has_suspension_fork: boolean
          id: string
          intake_date: string
          investor_id: string | null
          is_demo: boolean
          is_electric: boolean
          is_export: boolean
          listing_description: string | null
          listing_photos: string[]
          make: string
          model: string
          mpn: string | null
          owner_id: string | null
          part_exchange_invoice_id: string | null
          photos: string[] | null
          profit_share_pct: number | null
          purchase_cost: number | null
          purchase_date: string | null
          purchase_price: number | null
          purchase_price_from_components: boolean
          purchase_sync_error: string | null
          purchase_sync_status: string
          purchase_vat_treatment: string | null
          quickbooks_purchase_journal_id: string | null
          reference: string | null
          sale_price: number | null
          serial_number: string | null
          shopify_delist_required_at: string | null
          shopify_handle: string | null
          shopify_manual_listed_at: string | null
          shopify_manual_listed_by: string | null
          shopify_manual_stale: boolean
          size: string | null
          sku: string | null
          sold_at: string | null
          source: Database["public"]["Enums"]["bike_source"]
          spec_values: NonNullable<Json>
          status: Database["public"]["Enums"]["bike_status"]
          storage_bay_id: string | null
          updated_at: string
          weight_kg: number | null
          xero_purchase_journal_id: string | null
          xero_purchase_sync_error: string | null
          xero_purchase_sync_status: string | null
          xero_purchase_vat_journal_id: string | null
          year: number | null
        }
        SetofOptions: {
          from: "*"
          to: "bikes"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_investor_portfolios: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      next_invoice_number: { Args: { _business_id?: string }; Returns: string }
      parts_barcode_lookup: { Args: { p_code: string }; Returns: Json }
      parts_stock_adjust: {
        Args: { p_part: string; p_quantity: number; p_reason?: string }
        Returns: Json
      }
      parts_stock_receive: { Args: { p_lines: Json }; Returns: Json }
      parts_supplier_filters: {
        Args: { p_include_delisted?: boolean; p_supplier?: string }
        Returns: Json
      }
      parts_supplier_import_cancel: {
        Args: { p_import: string }
        Returns: undefined
      }
      parts_supplier_import_finish: {
        Args: { p_import: string }
        Returns: Json
      }
      parts_supplier_import_preview: {
        Args: { p_import: string }
        Returns: Json
      }
      parts_supplier_import_rows: {
        Args: { p_import: string; p_rows: Json }
        Returns: number
      }
      parts_supplier_import_start: {
        Args: {
          p_column_map: Json
          p_expected_rows: number
          p_file_name: string
          p_price_only?: boolean
          p_supplier: string
        }
        Returns: string
      }
      parts_supplier_part_details_get: {
        Args: { p_price_id: string }
        Returns: Json
      }
      parts_supplier_search: {
        Args: {
          p_brand?: string
          p_category?: string
          p_include_delisted?: boolean
          p_limit?: number
          p_offset?: number
          p_query: string
          p_sort?: string
          p_stock?: string
          p_supplier?: string
        }
        Returns: {
          barcode: string
          brand: string
          category: string
          delisted_at: string
          fuzzy: boolean
          has_details: boolean
          id: string
          image_url: string
          name: string
          price_breaks: Json
          product_code: string
          srp: number
          srp_includes_vat: boolean
          stock: string
          supplier_id: string
          supplier_name: string
          total_count: number
          trade_includes_vat: boolean
          trade_price: number
          vat_exempt: boolean
        }[]
      }
      promote_bike_to_listed: {
        Args: { _bike_id: string; _channel: string }
        Returns: undefined
      }
      public_bike_search_allow: { Args: { _visitor: string }; Returns: boolean }
      public_bike_search_reserve_upstream: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      read_historical_parts: {
        Args: Record<PropertyKey, never>
        Returns: {
          barcode: string | null
          brand: string | null
          business_id: string
          catalogue_price: number | null
          category: string | null
          created_at: string
          id: string
          photos: string[]
          sku: string | null
          source_file: string
          source_handle: string
          title: string
          updated_at: string
          variant_key: string
        }[]
        SetofOptions: {
          from: "*"
          to: "historical_parts"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      record_bike_sale: { Args: { p: Json }; Returns: Json }
      record_investor_payout: {
        Args: {
          _amount: number
          _id: string
          _investor_id: string
          _note?: string
          _paid_on: string
        }
        Returns: {
          amount: number
          business_id: string
          created_at: string
          created_by: string
          id: string
          investor_id: string
          note: string | null
          paid_on: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "investor_payouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_part_sale: {
        Args: {
          _customer_name: string
          _gross: number
          _is_export: boolean
          _part_id: string
          _sale_date: string
          _scheme: string
        }
        Returns: Json
      }
      record_stock_sale: { Args: { p: Json }; Returns: Json }
      regenerate_bike_reference: { Args: { _bike_id: string }; Returns: string }
      remove_legacy_investment: {
        Args: { _import_id: string; _index: number; _investor_id: string }
        Returns: undefined
      }
      remove_slot_part: { Args: { p: Json }; Returns: Json }
      reserve_shopify_handle: {
        Args: { _bike_id: string; _handle: string }
        Returns: string
      }
      save_bike_component_costs: {
        Args: { _bike_id: string; _costs: Json }
        Returns: number
      }
      set_investor_opening_balance: {
        Args: {
          _investor_id: string
          _notes?: string
          _opening_balance: number
        }
        Returns: {
          business_id: string
          created_at: string
          id: string
          investor_id: string
          notes: string | null
          opening_balance: number
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "investor_accounts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_investor_status: {
        Args: { _investor_id: string; _is_active: boolean }
        Returns: {
          business_id: string
          created_at: string
          investor_id: string
          is_active: boolean
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "investor_status"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      stock_part_delete_blocker: { Args: { p: Json }; Returns: string }
      strip_component: { Args: { p: Json }; Returns: Json }
      walkthrough_save: {
        Args: { _action: string; _flag?: string }
        Returns: Json
      }
      walkthrough_status: { Args: Record<PropertyKey, never>; Returns: Json }
    }
    Enums: {
      bike_source: "owned" | "customer_consignment" | "investor"
      bike_status:
        | "intake"
        | "cleaning"
        | "inspection"
        | "pending_approval"
        | "repair"
        | "photos"
        | "ready"
        | "listed"
        | "sold"
        | "pending_intake"
        | "in_stock"
        | "awaiting_collection"
        | "collection_in_progress"
        | "in_transit"
        | "split_for_parts"
        | "collected"
        | "delivered"
      finance_scheme: "vat_qualifying" | "margin_scheme" | "commercial_vat"
      fulfilment_stage:
        | "intake"
        | "cleaning"
        | "inspection"
        | "repair"
        | "ready"
      invoice_status: "draft" | "issued" | "paid" | "overdue" | "cancelled"
      invoice_type: "sale" | "service" | "detailing" | "part_sale"
      job_type: "workshop" | "detailing"
      part_type:
        | "secondhand_bought"
        | "secondhand_stripped"
        | "new_resale"
        | "new_fitted"
      stock_status: "in_stock" | "reserved" | "sold" | "damaged"
      user_role:
        | "admin"
        | "mechanic"
        | "detailer"
        | "owner"
        | "accountant"
        | "social_manager"
        | "investor"
        | "customer_service"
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
    Enums: {
      bike_source: ["owned", "customer_consignment", "investor"],
      bike_status: [
        "intake",
        "cleaning",
        "inspection",
        "pending_approval",
        "repair",
        "photos",
        "ready",
        "listed",
        "sold",
        "pending_intake",
        "in_stock",
        "awaiting_collection",
        "collection_in_progress",
        "in_transit",
        "split_for_parts",
        "collected",
        "delivered",
      ],
      finance_scheme: ["vat_qualifying", "margin_scheme", "commercial_vat"],
      fulfilment_stage: ["intake", "cleaning", "inspection", "repair", "ready"],
      invoice_status: ["draft", "issued", "paid", "overdue", "cancelled"],
      invoice_type: ["sale", "service", "detailing", "part_sale"],
      job_type: ["workshop", "detailing"],
      part_type: [
        "secondhand_bought",
        "secondhand_stripped",
        "new_resale",
        "new_fitted",
      ],
      stock_status: ["in_stock", "reserved", "sold", "damaged"],
      user_role: [
        "admin",
        "mechanic",
        "detailer",
        "owner",
        "accountant",
        "social_manager",
        "investor",
        "customer_service",
      ],
    },
  },
} as const
