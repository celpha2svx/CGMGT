export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type StaffRole = 'rep' | 'assistant';
export type BatchStatus = 'pending_review' | 'ready' | 'exported';
export type FlagKind = 'row' | 'missing';
export type FlagStatus = 'open' | 'resolved' | 'dismissed';

export interface Database {
  public: {
    Tables: {
      course_reps: {
        Row: {
          user_id: string;
          email: string;
          role: StaffRole;
          created_at: string;
        };
        Insert: {
          user_id: string;
          email: string;
          role: StaffRole;
          created_at?: string;
        };
        Update: {
          user_id?: string;
          email?: string;
          role?: StaffRole;
          created_at?: string;
        };
        Relationships: [];
      };
      students: {
        Row: {
          id: string;
          sort_key: number;
          name: string;
          matric_no: string;
          is_default: boolean;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          sort_key: number;
          name: string;
          matric_no: string;
          is_default?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          sort_key?: number;
          name?: string;
          matric_no?: string;
          is_default?: boolean;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      export_batches: {
        Row: {
          id: string;
          course_code: string;
          course_key: string;
          course_title: string;
          status: BatchStatus;
          link_open: boolean;
          source_batch_id: string | null;
          created_by: string;
          created_at: string;
          unlocked_at: string | null;
          exported_at: string | null;
        };
        Insert: {
          id?: string;
          course_code: string;
          course_title: string;
          status?: BatchStatus;
          link_open?: boolean;
          source_batch_id?: string | null;
          created_by: string;
          created_at?: string;
          unlocked_at?: string | null;
          exported_at?: string | null;
        };
        Update: {
          id?: string;
          course_code?: string;
          course_title?: string;
          status?: BatchStatus;
          link_open?: boolean;
          source_batch_id?: string | null;
          created_by?: string;
          created_at?: string;
          unlocked_at?: string | null;
          exported_at?: string | null;
        };
        Relationships: [];
      };
      export_batch_students: {
        Row: {
          id: string;
          batch_id: string;
          student_id: string | null;
          sort_key: number;
          sn: number;
          name: string;
          matric_no: string;
          confirmed_at: string | null;
        };
        Insert: {
          id?: string;
          batch_id: string;
          student_id?: string | null;
          sort_key: number;
          sn: number;
          name: string;
          matric_no: string;
          confirmed_at?: string | null;
        };
        Update: {
          id?: string;
          batch_id?: string;
          student_id?: string | null;
          sort_key?: number;
          sn?: number;
          name?: string;
          matric_no?: string;
          confirmed_at?: string | null;
        };
        Relationships: [];
      };
      batch_flags: {
        Row: {
          id: string;
          batch_id: string;
          kind: FlagKind;
          batch_student_id: string | null;
          proposed_name: string | null;
          proposed_matric_no: string | null;
          comment: string | null;
          status: FlagStatus;
          submitter_ip_hash: string | null;
          created_at: string;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        Insert: {
          id?: string;
          batch_id: string;
          kind: FlagKind;
          batch_student_id?: string | null;
          proposed_name?: string | null;
          proposed_matric_no?: string | null;
          comment?: string | null;
          status?: FlagStatus;
          submitter_ip_hash?: string | null;
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          id?: string;
          batch_id?: string;
          kind?: FlagKind;
          batch_student_id?: string | null;
          proposed_name?: string | null;
          proposed_matric_no?: string | null;
          comment?: string | null;
          status?: FlagStatus;
          submitter_ip_hash?: string | null;
          created_at?: string;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          id: number;
          actor_id: string | null;
          action: string;
          batch_id: string | null;
          detail: Json | null;
          created_at: string;
        };
        Insert: {
          actor_id?: string | null;
          action: string;
          batch_id?: string | null;
          detail?: Json | null;
          created_at?: string;
        };
        Update: {
          actor_id?: string | null;
          action?: string;
          batch_id?: string | null;
          detail?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          key: string;
          window_start: string;
          hits: number;
        };
        Insert: {
          key: string;
          window_start: string;
          hits?: number;
        };
        Update: {
          key?: string;
          window_start?: string;
          hits?: number;
        };
        Relationships: [];
      };
      export_events: {
        Row: {
          id: string;
          batch_id: string;
          format: 'docx' | 'xlsx';
          downloaded_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          batch_id: string;
          format: 'docx' | 'xlsx';
          downloaded_by: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          batch_id?: string;
          format?: 'docx' | 'xlsx';
          downloaded_by?: string;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      staff_role: {
        Args: Record<PropertyKey, never>;
        Returns: string | null;
      };
      is_staff: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_rep: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      normalize_matric: {
        Args: { p: string };
        Returns: string;
      };
      consume_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      create_batch: {
        Args: {
          p_course_code: string;
          p_course_title: string;
          p_student_ids: string[];
        };
        Returns: string;
      };
      confirm_batch_student: {
        Args: { p_batch_id: string; p_batch_student_id: string };
        Returns: boolean;
      };
      submit_review_flag: {
        Args: {
          p_batch_id: string;
          p_kind: FlagKind;
          p_batch_student_id: string | null;
          p_proposed_name: string | null;
          p_proposed_matric_no: string | null;
          p_comment: string | null;
          p_submitter_ip_hash: string;
        };
        Returns: string;
      };
      resync_batch: {
        Args: { p_source_batch_id: string };
        Returns: string;
      };
      set_link_open: {
        Args: { p_batch_id: string; p_open: boolean };
        Returns: undefined;
      };
      apply_flag: {
        Args: { p_flag_id: string; p_name: string; p_matric_no: string };
        Returns: undefined;
      };
      dismiss_flag: {
        Args: { p_flag_id: string };
        Returns: undefined;
      };
      unlock_batch: {
        Args: { p_batch_id: string };
        Returns: { unconfirmed: number };
      };
      mark_exported: {
        Args: { p_batch_id: string };
        Returns: undefined;
      };
      record_export: {
        Args: { p_batch_id: string; p_format: 'docx' | 'xlsx' };
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
