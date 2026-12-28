import { PageHeader } from '@/components/PageHeader'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { TransactionsView } from '@/features/finance/TransactionsView'
import { RecurringList } from '@/features/finance/RecurringList'
import { TypeSummary } from '@/features/finance/TypeSummary'

export function TransactionsPage() {
  return (
    <>
      <PageHeader title="Гүйлгээ" description="Бүх орлого, зарлага, данс хоорондын шилжүүлэг." />
      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">Бүх гүйлгээ</TabsTrigger>
          <TabsTrigger value="recurring">Давтагдах</TabsTrigger>
        </TabsList>
        <TabsContent value="all">
          <TransactionsView />
        </TabsContent>
        <TabsContent value="recurring">
          <RecurringList />
        </TabsContent>
      </Tabs>
    </>
  )
}

export function IncomePage() {
  return (
    <>
      <PageHeader title="Орлого" description="Цалин, бизнес болон бусад орлогын бүртгэл." />
      <TypeSummary type="income" />
      <TransactionsView fixedType="income" />
    </>
  )
}

export function ExpensesPage() {
  return (
    <>
      <PageHeader title="Зарлага" description="Өдөр тутмын зардлаа ангиллаар хянаарай." />
      <TypeSummary type="expense" />
      <TransactionsView fixedType="expense" />
    </>
  )
}
