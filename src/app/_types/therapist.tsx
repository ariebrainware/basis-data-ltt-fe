export interface TherapistType {
  ID: number
  full_name: string
  email: string
  phone_number: string
  address: string
  date_of_birth: string
  nik: string
  weight: number
  height: number
  role: string
  is_approved: boolean
  commission?: string
  night_shift?: boolean
}
