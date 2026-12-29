import { Box, Text, VStack } from '@devup-ui/react'
import Markdown from 'react-markdown'

import { _components } from '@/mdx-components'
import joinKoreanParticles from '@/utils/join-korean-particles'

import { CustomCodeBlock } from './mdx/components/CustomCodeBlock'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './mdx/components/Table'
import { PropsTableLabel } from './PropsTableLabel'

interface ComponentProp {
  property: string
  description?: string
  type?: string
  default?: string
}

const MdxComponentsWithCodeBlock = ({ children }: { children?: string }) => {
  return (
    <Markdown
      components={{
        ...(_components as any),
        code: CustomCodeBlock,
      }}
      rehypePlugins={[joinKoreanParticles]}
    >
      {children}
    </Markdown>
  )
}

interface PropTableProps {
  componentProps: ComponentProp[]
}

export const PropsTable = async (props: PropTableProps) => {
  const { componentProps } = props

  return (
    <Box maxWidth="100%" overflow="auto" width="100%">
      <Table border={0} style={{ minWidth: '600px' }}>
        <TableHead>
          <TableRow>
            <TableHeaderCell>
              <PropsTableLabel name="prop" />
            </TableHeaderCell>
            <TableHeaderCell>
              <PropsTableLabel name="description" />
            </TableHeaderCell>
            <TableHeaderCell>
              <PropsTableLabel name="type" />
            </TableHeaderCell>
            <TableHeaderCell>
              <PropsTableLabel name="default" />
            </TableHeaderCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {componentProps.length === 0 && (
            <TableRow>
              <TableCell colSpan={3}>
                <Text>
                  <PropsTableLabel name="empty" />
                </Text>
              </TableCell>
            </TableRow>
          )}
          {componentProps.map(
            ({ property, description, type, default: defaultValue }) => (
              <TableRow key={property}>
                <TableCell>
                  <Text typography="bodyBold">{property}</Text>
                </TableCell>
                <TableCell>
                  {/* Not on the cell, as browsers differ in what `max-width` does to one */}
                  <Box
                    maxW={['280px', '360px']}
                    w="max-content"
                    whiteSpace="normal"
                  >
                    <MdxComponentsWithCodeBlock>
                      {description}
                    </MdxComponentsWithCodeBlock>
                  </Box>
                </TableCell>
                <TableCell>
                  <VStack>
                    <MdxComponentsWithCodeBlock>
                      {type?.replaceAll('"', "'")}
                    </MdxComponentsWithCodeBlock>
                  </VStack>
                </TableCell>
                <TableCell>
                  <MdxComponentsWithCodeBlock>
                    {defaultValue}
                  </MdxComponentsWithCodeBlock>
                </TableCell>
              </TableRow>
            ),
          )}
        </TableBody>
      </Table>
    </Box>
  )
}
