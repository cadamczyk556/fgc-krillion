// Hand-written to match supabase/migrations. Same shape as `supabase gen types typescript`,
// so it can be replaced by generated output once the CLI is linked.

export type Database = {
  public: {
    Tables: {
      prompts: {
        Row: { id: string; prompt_date: string; position: number; game: string; question: string; created_at: string };
        Insert: {
          id?: string;
          prompt_date: string;
          position?: number;
          game: string;
          question: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["prompts"]["Insert"]>;
        Relationships: [];
      };
      answers: {
        Row: {
          id: string;
          prompt_id: string;
          canonical_name: string;
          aliases: string[];
          rarity_score: number;
          seed_rarity: number | null;
          guess_count: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          prompt_id: string;
          canonical_name: string;
          aliases?: string[];
          rarity_score?: number;
          seed_rarity?: number | null;
          guess_count?: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["answers"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "answers_prompt_id_fkey";
            columns: ["prompt_id"];
            isOneToOne: false;
            referencedRelation: "prompts";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_submissions: {
        Row: {
          id: number;
          prompt_id: string;
          player_id: string;
          raw_input: string;
          answer_id: string | null;
          similarity: number | null;
          created_at: string;
        };
        Insert: {
          prompt_id: string;
          player_id: string;
          raw_input: string;
          answer_id?: string | null;
          similarity?: number | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["daily_submissions"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      match_guess: {
        Args: { p_prompt_id: string; p_player_id: string; p_input: string; p_threshold: number };
        Returns: {
          answer_id: string;
          canonical_name: string;
          rarity_score: number;
          similarity: number;
          already_found: boolean;
          is_tod: boolean;
        }[];
      };
      normalize_guess: { Args: { input: string }; Returns: string };
      refresh_rarity: { Args: { p_prompt_id: string }; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
