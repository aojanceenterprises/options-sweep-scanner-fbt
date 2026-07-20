import * as React from "react"
import { useToast as useHookToast } from "@/hooks/use-toast"

export function useToast() {
  return useHookToast()
}
