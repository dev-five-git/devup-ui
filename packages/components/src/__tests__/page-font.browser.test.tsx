import { describe, expect, it } from 'bun:test'
import { render } from 'bun-test-env-dom'
import type { ReactElement } from 'react'

import {
  BottomSheet,
  Button,
  ColorPicker,
  Confirm,
  DatePicker,
  Dropdown,
  Footer,
  Header,
  Input,
  Menu,
  Pagination,
  PaginationBar,
  PeriodPicker,
  Search,
  Select,
  SelectContainer,
  SelectTrigger,
  Slider,
  Snackbar,
  Stepper,
  StepperContainer,
  StepperInput,
  Tab,
  TabList,
  TabTrigger,
  Textarea,
  TimePicker,
  Uploader,
} from '../index'
import { pageFont } from '../utils/pageFont'

const nothing = () => {}
const own = { className: 'own' }

// Browsers do not draw these in the font of the page by themselves
describe('buttons and fields with text take the font of the page', () => {
  it.each<[string, number, () => ReactElement]>([
    ['Button', 1, () => <Button {...own}>Text</Button>],
    ['Input', 1, () => <Input {...own} defaultValue="Text" />],
    ['Search', 1, () => <Search {...own} defaultValue="Text" />],
    ['Textarea', 1, () => <Textarea {...own} defaultValue="Text" />],
    [
      'Stepper',
      1,
      () => (
        <Stepper defaultValue={1}>
          <StepperContainer>
            <StepperInput {...own} />
          </StepperContainer>
        </Stepper>
      ),
    ],
    [
      'Select',
      2,
      () => (
        <Select defaultOpen type="checkbox">
          <SelectTrigger {...own}>Open</SelectTrigger>
          <SelectContainer confirmButtonText="Done" showConfirmButton />
        </Select>
      ),
    ],
    [
      'Tab',
      1,
      () => (
        <Tab defaultValue="a">
          <TabList aria-label="Tabs">
            <TabTrigger {...own} value="a">
              Text
            </TabTrigger>
          </TabList>
        </Tab>
      ),
    ],
    [
      'Pagination',
      3,
      () => (
        <Pagination
          classNames={{ button: 'own' }}
          defaultPage={1}
          totalPages={3}
        />
      ),
    ],
    [
      'Pagination with a field',
      1,
      () => (
        <Pagination
          classNames={{ input: 'own' }}
          defaultPage={1}
          totalPages={3}
          type="input"
        />
      ),
    ],
    [
      'PaginationBar',
      3,
      () => <PaginationBar classNames={{ pageSize: 'own' }} totalItems={5} />,
    ],
    [
      'Dropdown',
      1,
      () => <Dropdown {...own} options={[]} placeholder="Text" />,
    ],
    [
      'Menu',
      1,
      () => (
        <Menu
          classNames={{ item: 'own' }}
          groups={[{ items: [{ items: [], label: 'Text' }] }]}
        />
      ),
    ],
    [
      'Footer',
      5,
      () => (
        <Footer
          familySites={[{ href: '/', label: 'Site' }]}
          languages={[{ label: 'Text', value: 'en' }]}
          links={[{ href: '/', label: 'Text' }]}
          menus={[
            { items: [], title: 'One' },
            { items: [], title: 'Two' },
          ]}
        />
      ),
    ],
    [
      'Header',
      1,
      () => (
        <Header
          classNames={{ item: 'own' }}
          items={[{ items: [], label: 'Text' }]}
          logo="Logo"
          themeButton={false}
        />
      ),
    ],
    [
      'ColorPicker',
      1,
      () => (
        <ColorPicker classNames={{ input: 'own' }} defaultValue="#774CC5" />
      ),
    ],
    ['DatePicker', 3, () => <DatePicker defaultValue="2024-11-21" />],
    [
      'PeriodPicker',
      7,
      () => (
        <PeriodPicker
          defaultValue={{ end: '2024-11-12', start: '2024-10-30' }}
        />
      ),
    ],
    ['TimePicker', 4, () => <TimePicker defaultValue="15:43" />],
    ['Uploader', 1, () => <Uploader classNames={{ button: 'own' }} />],
    ['Slider', 1, () => <Slider classNames={{ input: 'own' }} />],
    [
      'Snackbar',
      1,
      () => (
        <Snackbar
          action={{ label: 'Undo', onClick: nothing }}
          classNames={{ action: 'own' }}
        >
          Text
        </Snackbar>
      ),
    ],
    [
      'Confirm',
      2,
      () => (
        <Confirm onCancel={nothing} onConfirm={nothing} open title="Title" />
      ),
    ],
    [
      'BottomSheet',
      3,
      () => (
        <BottomSheet
          action={{ label: 'Apply', onClick: nothing }}
          cancelLabel="Not now"
          classNames={{ action: 'own', cancel: 'own', option: 'own' }}
          onClose={nothing}
          open
          options={[{ label: '10', value: '10' }]}
          title="Title"
        />
      ),
    ],
  ])('%s', (_, count, element) => {
    const { baseElement } = render(element())
    const texts = [
      ...baseElement.querySelectorAll<HTMLInputElement>(
        'button, input:not([type=range], [aria-hidden]), textarea',
      ),
    ].filter((field) => field.textContent.trim() || field.value)

    expect(texts).toHaveLength(count)
    for (const text of texts) expect(text).toHaveClass(pageFont)
    // Along with the class names they are given
    for (const text of baseElement.querySelectorAll('.own')) {
      expect(text).toHaveClass('own')
    }
  })
})
