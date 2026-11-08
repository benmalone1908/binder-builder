import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { addSetToMySets } from "@/data/user-sets";
import { toast } from "sonner";
import { setFormSchema, type SetFormValues } from "@/lib/schemas";
import { SPORT_LABELS } from "@/lib/sports";
import type { Sport } from "@/lib/sports";
import type { Tables } from "@/integrations/supabase/types";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ComboboxWithCreate } from "@/components/shared/ComboboxWithCreate";
import { CoverImageInput } from "@/components/shared/CoverImageInput";
import { CollectionMultiSelect } from "@/components/shared/CollectionMultiSelect";
import { SET_TYPE_LABELS } from "@/lib/set-types";

type SetRow = Tables<"library_sets">;

interface SetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  set?: SetRow | null;
  onSuccess: () => void;
}

export function SetFormDialog({ open, onOpenChange, set, onSuccess }: SetFormDialogProps) {
  const { user } = useAuth();
  const isEditing = !!set;
  const [collectionIds, setCollectionIds] = useState<string[]>([]);

  const form = useForm<SetFormValues>({
    resolver: zodResolver(setFormSchema),
    defaultValues: {
      sport: "baseball",
      name: "",
      year: new Date().getFullYear(),
      brand: "",
      product_line: "",
      set_type: "base",
      insert_set_name: "",
      cover_image_url: "",
      notes: "",
    },
  });

  useEffect(() => {
    if (set) {
      form.reset({
        sport: (set.sport as Sport) || "baseball",
        name: set.name,
        year: set.year,
        brand: set.brand,
        product_line: set.product_line,
        set_type: set.set_type,
        insert_set_name: set.insert_set_name || "",
        cover_image_url: set.cover_image_url || "",
        notes: set.notes || "",
      });
      // Load existing collection associations
      supabase
        .from("user_collection_sets")
        .select("user_collection_id")
        .eq("library_set_id", set.id)
        .then(({ data }) => {
          if (data) {
            setCollectionIds(data.map((sc) => sc.user_collection_id));
          }
        });
    } else {
      form.reset({
        sport: "baseball",
        name: "",
        year: new Date().getFullYear(),
        brand: "",
        product_line: "",
        set_type: "base",
        insert_set_name: "",
        cover_image_url: "",
        notes: "",
      });
      setCollectionIds([]);
    }
  }, [set, open]);

  const isMultiYear = form.watch("set_type") === "multi_year_insert";

  async function onSubmit(values: SetFormValues) {
    if (!user) return;
    let setId: string;

    if (isEditing) {
      const { error } = await supabase
        .from("library_sets")
        .update(values)
        .eq("id", set!.id);

      if (error) {
        toast.error("Failed to update set: " + error.message);
        return;
      }
      setId = set!.id;

      // Update collection associations: delete existing and insert new
      // Scoped to the current user's collections so other users' associations survive.
      toast.success("Set updated");
      const { data: myCollections, error: collectionsError } = await supabase
        .from("user_collections")
        .select("id")
        .eq("user_id", user.id);
      if (collectionsError) {
        // The set itself is saved; stop before a partial sync can leave duplicates.
        toast.error("Failed to update collections: " + collectionsError.message);
        onOpenChange(false);
        onSuccess();
        return;
      }
      const myCollectionIds = (myCollections ?? []).map((c) => c.id);
      if (myCollectionIds.length > 0) {
        const { error: deleteError } = await supabase
          .from("user_collection_sets")
          .delete()
          .eq("library_set_id", setId)
          .in("user_collection_id", myCollectionIds);
        if (deleteError) {
          toast.error("Failed to update collections: " + deleteError.message);
          onOpenChange(false);
          onSuccess();
          return;
        }
      }
    } else {
      const { data, error } = await supabase
        .from("library_sets")
        .insert(values)
        .select("id")
        .single();

      if (error || !data) {
        toast.error("Failed to create set: " + (error?.message || "Unknown error"));
        return;
      }
      setId = data.id;
      const { error: addError } = await addSetToMySets(user.id, setId);
      if (addError) {
        toast.error("Set created, but adding it to My Sets failed: " + addError.message);
      } else {
        toast.success("Set created");
      }
    }

    // Insert collection associations
    if (collectionIds.length > 0) {
      const associations = collectionIds.map((collectionId) => ({
        library_set_id: setId,
        user_collection_id: collectionId,
      }));
      const { error: insertError } = await supabase
        .from("user_collection_sets")
        .insert(associations);
      if (insertError) {
        toast.error("Failed to update collections: " + insertError.message);
      }
    }

    onOpenChange(false);
    onSuccess();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Set" : "New Set"}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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

            {(form.watch("set_type") === "insert" || form.watch("set_type") === "multi_year_insert") && (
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
                      setId={set?.id}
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

            <div className="space-y-2">
              <label className="text-sm font-medium">Collections</label>
              <CollectionMultiSelect
                value={collectionIds}
                onChange={setCollectionIds}
                placeholder="Add to collections..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit">{isEditing ? "Save" : "Create"}</Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
