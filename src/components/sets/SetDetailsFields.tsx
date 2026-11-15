import type { UseFormReturn } from "react-hook-form";
import type { SetFormValues } from "@/lib/schemas";
import { SPORT_LABELS } from "@/lib/sports";
import { SET_TYPE_LABELS } from "@/lib/set-types";
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ComboboxWithCreate } from "@/components/shared/ComboboxWithCreate";
import { CoverImageInput } from "@/components/shared/CoverImageInput";

interface SetDetailsFieldsProps {
  form: UseFormReturn<SetFormValues>;
  // Names the uploaded cover file after the set when editing; new sets get a random name.
  setId?: string;
  // For callers that have no cover image or notes to offer.
  hideExtras?: boolean;
}

// Must render inside a <Form {...form}> provider.
export function SetDetailsFields({ form, setId, hideExtras = false }: SetDetailsFieldsProps) {
  const setType = form.watch("set_type");
  const isMultiYear = setType === "multi_year_insert";

  return (
    <>
      <FormField
        control={form.control}
        name="sport"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Sport</FormLabel>
            <Select onValueChange={field.onChange} value={field.value}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {Object.entries(SPORT_LABELS).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Name</FormLabel>
            <FormControl>
              <Input placeholder="2024 Topps Series 1 Base" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className={isMultiYear ? "" : "grid grid-cols-2 gap-4"}>
        {!isMultiYear && (
          <FormField
            control={form.control}
            name="year"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Year</FormLabel>
                <FormControl>
                  <Input type="number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <FormField
          control={form.control}
          name="set_type"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Type</FormLabel>
              <Select onValueChange={field.onChange} value={field.value}>
                <FormControl>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {Object.entries(SET_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={form.control}
        name="brand"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Brand</FormLabel>
            <FormControl>
              <ComboboxWithCreate
                table="brands"
                value={field.value}
                onChange={field.onChange}
                placeholder="Select brand"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={form.control}
        name="product_line"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Product Line</FormLabel>
            <FormControl>
              <ComboboxWithCreate
                table="product_lines"
                value={field.value}
                onChange={field.onChange}
                placeholder="Select product line"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      {(setType === "insert" || setType === "multi_year_insert") && (
        <FormField
          control={form.control}
          name="insert_set_name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Insert Set</FormLabel>
              <FormControl>
                <ComboboxWithCreate
                  table="insert_sets"
                  value={field.value || ""}
                  onChange={field.onChange}
                  placeholder="Select insert set"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      {!hideExtras && (
        <>
          <FormField
            control={form.control}
            name="cover_image_url"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Cover Image</FormLabel>
                <FormControl>
                  <CoverImageInput
                    value={field.value || ""}
                    onChange={field.onChange}
                    setId={setId}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="notes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Notes</FormLabel>
                <FormControl>
                  <Textarea placeholder="Optional notes..." rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </>
  );
}
