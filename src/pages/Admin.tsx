import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ReferenceDataTab } from "@/components/admin/ReferenceDataTab";
import { UsersTab } from "@/components/admin/UsersTab";
import { SetLibraryTab } from "@/components/admin/SetLibraryTab";

export default function Admin() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage users, reference data, and the set library
        </p>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="reference">Reference data</TabsTrigger>
          <TabsTrigger value="library">Set library</TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6">
          <UsersTab />
        </TabsContent>

        <TabsContent value="reference" className="mt-6">
          <Tabs defaultValue="brands">
            <TabsList>
              <TabsTrigger value="brands">Brands</TabsTrigger>
              <TabsTrigger value="product_lines">Product Lines</TabsTrigger>
              <TabsTrigger value="insert_sets">Insert Sets</TabsTrigger>
            </TabsList>

            <TabsContent value="brands" className="mt-4">
              <ReferenceDataTab table="brands" title="Brands" />
            </TabsContent>

            <TabsContent value="product_lines" className="mt-4">
              <ReferenceDataTab table="product_lines" title="Product Lines" />
            </TabsContent>

            <TabsContent value="insert_sets" className="mt-4">
              <ReferenceDataTab table="insert_sets" title="Insert Sets" />
            </TabsContent>
          </Tabs>
        </TabsContent>

        <TabsContent value="library" className="mt-6">
          <SetLibraryTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
