import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function DemoDestinationPage() {
  return (
    <div className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>AARISE ONE — Build. Innovate. Achieve.</CardTitle>
              <Badge variant="info">Safe Local Destination</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-slate-600">
            <p>
              Welcome to the local AARISE ONE landing page. Your advertisement click was routed
              safely via <code>rel=&quot;noopener noreferrer sponsored&quot;</code> and tracked
              through <code>/v1/events/batch</code>.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild>
                <Link href="/demo/advertisements">Back to Advertisements Demo</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/publisher">Open Publisher Dashboard</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href="/advertiser">Open Advertiser Dashboard</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
