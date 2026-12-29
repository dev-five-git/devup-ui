# 예제 설명 166개: 영어와 한국어

## bottom-sheet

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Set `open` and answer `onClose`, which a press outside, `Escape` and the handle call. Drag the handle down a third of the sheet, or flick it, to close it too. Give a sheet without a `title` an `aria-label`. | **기본**<br>화면 아래에서 올라오는 시트입니다. `open`으로 열고, `onClose`가 호출되면 닫으세요. 시트 바깥이나 손잡이, `Escape`를 누르거나, 손잡이를 시트 높이의 3분의 1 이상 끌어 내리거나, 아래로 빠르게 튕기면 호출됩니다. `title`이 없으면 `aria-label`로 이름을 붙이세요. |
| 2_Action | **Action**<br>Use `action` for a button at the bottom, and `cancelLabel` for one before it that closes the sheet. | **버튼**<br>시트 아래쪽에 버튼을 둘 때 `action`을 쓰세요. 그 앞에 닫기 버튼도 두려면 `cancelLabel`에 글자를 넣으세요. |
| 3_Options | **Options**<br>Use `options` for things to pick one of, and `value` for the one picked now, which focus starts on. `onSelect` does not close the sheet by itself. | **하나 고르기**<br>목록에서 하나를 고르게 할 때 `options`를 쓰세요. 지금 고른 항목은 `value`로 정하고, 시트가 열리면 그 항목에 포커스가 갑니다. 골라도 시트가 저절로 닫히지는 않으니 `onSelect`에서 닫으세요. |
| 4_LongText | **Long Text**<br>A sheet stops 48px below the top of the screen. What does not fit scrolls between the title and the buttons. | **긴 글**<br>내용이 길어도 시트는 화면 위쪽에 48px을 남기고 멈춥니다. 넘치는 내용은 제목과 버튼 사이에서 스크롤됩니다. |
| 5_Colors | **Colors**<br>Use the `colors` prop to change the sheet and what covers the page. | **색상**<br>시트와 뒤 화면을 덮는 배경의 색은 `colors`로 바꾸세요. |

## button

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Variants | **Variant & Size**<br>`variant` is `default`, `primary` or `ghost`. `size` is how tall the button is: 32px, 40px or 48px. `xl` is as large as `lg`. | **모양과 크기**<br>버튼의 모양은 `variant`로 고르세요. `default`, `primary`, `ghost`가 있습니다. 높이는 `size`로 정하며 32px, 40px, 48px입니다. `xl`은 `lg`와 같습니다. |
| 2_Icon | **Icon**<br>Pass in an svg icon component into `icon` prop. If props like `stroke` and `fill` have `"currentColor"` value, the svg icon will follow the text color of the button. Without text the button is a square, which needs an `aria-label`. Its icon is 16px, 20px or 24px large. Pass one that is drawn in that size, or its lines get thicker. | **아이콘**<br>버튼에 아이콘을 넣을 때 `icon`을 쓰세요. SVG의 `stroke`나 `fill`이 `"currentColor"`이면 버튼의 글자색을 따라갑니다. 글자 없이 아이콘만 넣으면 정사각형 버튼이 되니 `aria-label`로 이름을 붙이세요. 이때 아이콘은 16px, 20px, 24px로 보입니다. 그 크기로 그린 아이콘을 넣어야 선이 굵어지지 않습니다. |
| 3_Danger | **Danger**<br>Use `danger` prop to signal caution. | **위험**<br>삭제처럼 조심해야 하는 동작에는 `danger`를 쓰세요. |
| 4_Disabled | **Disabled**<br>Use `disabled` prop to show disabled UI of the button. | **비활성**<br>버튼을 누를 수 없게 하려면 `disabled`를 쓰세요. |
| 5_Colors | **Colors**<br>Pass in an object containing color tokens into `colors` prop. You can change color of border, background, danger color and more using `primary`, `error`, `text`, and so on. A theme sets `primary` for all components, and can set `onPrimary` for text and marks on it, which are white, and `primaryLine` for thin lines, where `primary` is too close to what is behind them. | **색상**<br>버튼 하나의 색만 바꿀 때 `colors`를 쓰세요. `primary`, `error`, `text` 등으로 테두리, 배경, 위험 버튼의 색을 정합니다. 모든 컴포넌트의 색을 함께 바꾸려면 테마에 `primary`를 정하세요. 그 위의 흰 글자와 기호는 `onPrimary`로 바꿉니다. `primary`가 배경과 비슷해 얇은 선이 잘 보이지 않으면 `primaryLine`도 정하세요. |
| 6_Loading | **Loading**<br>Use `loading` while the button waits for something. It cannot be pressed meanwhile, unless `disableWhileLoading` is `false`, and `loadingLabel` is read to those who do not see the spinner. | **불러오는 중**<br>버튼을 누른 뒤 결과를 기다리는 동안 `loading`을 쓰세요. 그동안은 버튼을 누를 수 없습니다. 누를 수 있게 하려면 `disableWhileLoading`을 `false`로 두세요. `loadingLabel`은 스피너를 볼 수 없는 사용자에게 화면 낭독기가 읽어 주는 문구입니다. |

## checkbox

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Basic checkbox with a label. Users can click to toggle the checked state. | **기본**<br>레이블이 있는 체크박스입니다. 누를 때마다 선택되거나 해제됩니다. |
| 2_Checked | **Checked**<br>Use `defaultChecked` prop to set the initial checked state for uncontrolled usage, or use `checked` prop for controlled state management. | **선택됨**<br>처음부터 선택해 두려면 `defaultChecked`를 쓰세요. 선택 상태를 직접 관리하려면 `checked`를 쓰세요. |
| 3_Disabled | **Disabled**<br>Use `disabled` prop to prevent user interaction. The checkbox will have a muted appearance and cannot be toggled. | **비활성**<br>선택을 바꿀 수 없게 하려면 `disabled`를 쓰세요. 체크박스가 흐리게 보입니다. |
| 4_Colors | **Colors**<br>Pass in an object containing color tokens into `colors` prop. You can customize the checkbox appearance using `primary`, `border`, `text`, `inputBg`, and `checkIcon` color values. | **색상**<br>체크박스의 색은 `colors`로 바꾸세요. `primary`, `border`, `text`, `inputBg`, `checkIcon`을 정할 수 있습니다. |
| 5_Group | **Group**<br>Use `CheckboxGroup` for several options. It is a row from 768px and a column below, unless it has a `direction`. | **묶음**<br>옵션이 여러 개면 `CheckboxGroup`으로 묶으세요. 768px부터는 가로로, 그보다 좁으면 세로로 놓입니다. 방향을 고정하려면 `direction`을 정하세요. |
| 6_CheckOnly | **Check Only**<br>Use `variant="check"` for a check without a box. Many lines, as the terms under an agreement to all, are easier to read with it. One that is off has a gray check. | **체크만**<br>네모 없이 체크만 보입니다. 약관의 세부 항목처럼 줄이 많을 때 `variant="check"`를 쓰세요. 선택하지 않은 항목은 회색 체크로 보입니다. |
| 7_Indeterminate | **Indeterminate**<br>Use `indeterminate` on a checkbox for all of a list, while some of the list is checked. | **일부만 선택**<br>목록에서 일부만 선택했을 때, 전체 선택 체크박스에 `indeterminate`를 쓰세요. 체크 대신 가로줄이 보입니다. |

## color-picker

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Type a HEX code, or press the color to pick another one. Three digits are enough for a code on Enter or when the field loses focus. The value is always a HEX code such as `#774CC5`. | **기본**<br>HEX 코드를 입력하거나 색을 눌러 고릅니다. 세 자리만 입력해도 `Enter`를 누르거나 입력칸을 벗어나면 코드가 완성됩니다. 값은 항상 `#774CC5` 같은 HEX 코드입니다. |
| 2_Alpha | **Opacity**<br>Use `alpha` for colors that can be transparent, which have eight digits. | **투명도**<br>투명한 색도 고르게 하려면 `alpha`를 쓰세요. 투명한 색의 값은 여덟 자리입니다. |
| 3_Empty | **No color**<br>Without a color the panel starts from the main one of the theme, and takes it once it moves. | **색이 없을 때**<br>고른 색이 없으면 테마의 Primary 색에서 시작합니다. 창에서 색을 움직이기 전까지 값은 비어 있습니다. |
| 4_Error | **Error**<br>Use `error` and `errorMessage` to tell what is wrong with it. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. |
| 5_Disabled | **Disabled**<br>Use `disabled` to keep the color as it is. | **비활성**<br>색을 바꿀 수 없게 하려면 `disabled`를 쓰세요. |

## confirm

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Set `open` and answer `onConfirm` and `onCancel`, which a press outside and Escape call too. Focus starts on the cancel button. `danger` is for what cannot be undone. | **기본**<br>사용자에게 확인받을 때 씁니다. `open`으로 열고, `onConfirm`과 `onCancel`로 답을 받으세요. 창 바깥이나 `Escape`를 눌러도 `onCancel`이 호출됩니다. 창이 열리면 취소 버튼에 포커스가 갑니다. 되돌릴 수 없는 일에는 `danger`를 쓰세요. |
| 2_Alert | **Alert**<br>Leave `onCancel` out to tell something that has to be read. A press outside and Escape stand for the only button then. | **알림**<br>꼭 읽어야 하는 내용을 알릴 때는 `onCancel`을 빼세요. 확인 버튼만 나오고, 창 바깥이나 `Escape`를 눌러도 확인으로 처리됩니다. |
| 3_LongText | **Long Text**<br>A message taller than the screen scrolls between the title and the buttons. | **긴 글**<br>내용이 화면보다 길면 제목과 버튼 사이에서 스크롤됩니다. |
| 4_Labels | **Labels**<br>Name the buttons after what they do with `confirmLabel` and `cancelLabel`. Labels too long for one row stack, with confirm above. | **버튼 문구**<br>버튼에는 누르면 일어날 일을 적으세요. 확인 버튼은 `confirmLabel`, 취소 버튼은 `cancelLabel`로 정합니다. 문구가 길어 한 줄에 들어가지 않으면 확인 버튼이 위로 가고 취소 버튼이 아래에 놓입니다. |
| 5_Colors | **Colors**<br>Use the `colors` prop to change the dialog, and `icon` for a sign of your own in its circle, or `null` for none. | **색상**<br>창의 색은 `colors`로 바꾸세요. 동그라미 안의 아이콘을 바꾸려면 `icon`을 쓰고, 아이콘을 없애려면 `null`을 넣으세요. |

## date-picker

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Type the date, or pick it in the calendar, which shows the date as it is typed. Arrow keys change the part of the date they are in, and move over the days of the calendar. The value is a string such as `2024-11-21`. | **기본**<br>날짜를 입력하거나 달력에서 고릅니다. 입력하는 날짜는 달력에도 바로 보입니다. 입력칸에서 화살표 키를 누르면 커서가 있는 연, 월, 일이 바뀌고, 달력에서는 다른 날짜로 옮겨 갑니다. 값은 `2024-11-21` 같은 문자열입니다. |
| 2_Limits | **Limits**<br>Use `min` and `max` for the first and the last day there is, and `isDateDisabled` for days between them. A date that is typed and cannot be picked is told, and not taken. | **고를 수 있는 범위**<br>고를 수 있는 첫 날짜와 마지막 날짜는 `min`과 `max`로 정하세요. 그 사이에서 고를 수 없는 날짜는 `isDateDisabled`로 정합니다. 고를 수 없는 날짜를 입력하면 오류로 알려 주고 값은 바꾸지 않습니다. |
| 3_Language | **Language**<br>Use `locale` for the names of days and months, `separator` for what is between the numbers of a date, `weekStart` for the first day of the week and `labels` for the other words. | **언어**<br>요일과 달 이름의 언어는 `locale`로 정하세요. 연, 월, 일 사이의 기호는 `separator`, 한 주가 시작하는 요일은 `weekStart`, 나머지 문구는 `labels`로 바꿉니다. |
| 4_Error | **Error**<br>Use `error` and `errorMessage` to tell what is wrong with it. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. |
| 5_Disabled | **Disabled**<br>Use `disabled` to keep the date as it is. | **비활성**<br>날짜를 바꿀 수 없게 하려면 `disabled`를 쓰세요. |
| 6_Colors | **Colors**<br>Use the `colors` prop to change the day that is picked (`primary`), what is under the mouse (`primaryBackground`), the part that is typed (`primary20`), the icon and the rest. | **색상**<br>고른 날짜(`primary`), 마우스를 올렸을 때(`primaryBackground`), 입력 중인 부분(`primary20`), 아이콘 등의 색은 `colors`로 바꾸세요. |

## dropdown

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Give it `options` and a name, by a `Label` or an `aria-label`. It opens with a press, the arrow keys, Enter or Space, and typing goes to the option that starts so. | **기본**<br>목록에서 하나를 고릅니다. `options`를 넣고, `Label`이나 `aria-label`로 이름을 붙이세요. 누르거나 화살표 키, `Enter`, `Space`로 열 수 있고, 글자를 치면 그 글자로 시작하는 옵션으로 옮겨 갑니다. |
| 2_Disabled | **Disabled**<br>Use `disabled` for the field, or for one of its options. | **비활성**<br>고를 수 없게 하려면 `disabled`를 쓰세요. 전체에도, 옵션 하나에도 넣을 수 있습니다. |
| 3_Error | **Error**<br>Use `error` with an `errorMessage`, which describes the field. With `required`, a form asks for a choice by itself before it is sent. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. 꼭 골라야 하면 `required`를 넣으세요. 고르지 않고 폼을 보내면 선택하라는 안내가 저절로 나옵니다. |
| 4_ManyOptions | **Many Options**<br>A long list scrolls after five and a half options, and opens up where there is no room under the field. | **옵션이 많을 때**<br>목록은 옵션 다섯 개 반 높이까지 보이고, 더 길면 스크롤됩니다. 입력칸 아래에 자리가 없으면 위로 열립니다. |
| 5_Size | **Size**<br>It is 200px wide and 40px tall. Use `width` for another width, `100%` for that of what it is in, and `height` in pixels. | **크기**<br>기본 크기는 너비 200px, 높이 40px입니다. 너비는 `width`로 바꾸고, 놓인 자리를 채우려면 `100%`를 넣으세요. 높이는 `height`에 픽셀 수로 넣으세요. |
| 6_Colors | **Colors**<br>Use the `colors` prop to change the field and its list. | **색상**<br>입력칸과 목록의 색은 `colors`로 바꾸세요. |
| 7_Searchable | **Searchable**<br>Use `searchable` for many options. It leaves those with the text in their `label` or `keywords`, as `USA` finds New York, and Enter chooses the first. Korean is found while a syllable is typed, and by its first letters. | **검색**<br>옵션이 많아 찾기 어려울 때 `searchable`을 쓰세요. `label`이나 `keywords`에 검색어가 든 옵션만 남고, `Enter`를 누르면 첫 옵션을 고릅니다. 이 예제에서는 "뉴욕"이나 `USA`로 New York을 찾을 수 있습니다. 한글은 글자를 다 치기 전에도, 첫소리만 쳐도 찾습니다. |

## footer

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>The company goes inside, under a `logo`. A line of a string breaks where a `\|` is. `policies` are links of which `strong` ones stand out, and `contact` calls and writes to the company. They are under each other here, and side by side where the footer is 1280px wide or more, as in the next example. `onNavigate` is only here to keep the links from leaving this page. | **기본**<br>회사 정보를 안에 넣고, 로고는 `logo`에 넣으세요. 문자열로 넣은 줄은 좁은 곳에서 `\|`를 기준으로 줄이 바뀝니다. 약관 같은 링크는 `policies`에 넣고, 강조할 링크에는 `strong`을 쓰세요. 연락처는 `contact`에 넣으세요. 누르면 전화를 걸거나 메일을 쓸 수 있습니다. 여기서는 위아래로 놓였지만, 푸터의 폭이 1280px 이상이면 다음 예제처럼 옆으로 나란히 놓입니다. `onNavigate`는 예제의 링크를 눌러도 이 페이지를 벗어나지 않게 하려고 넣었습니다. |
| 2_Wide | **On a wide screen**<br>The same footer 1280px wide. Scroll it sideways to see the rest. It goes by its own width, and not by that of the screen. | **넓은 화면**<br>같은 푸터를 1280px 폭으로 보여 줍니다. 옆으로 스크롤하면 나머지도 볼 수 있습니다. 푸터의 모양은 화면이 아니라 푸터가 놓인 폭을 따릅니다. |
| 3_Bar | **Languages and other places**<br>`languages`, `social` and `familySites` are at the end, after what the company promises. Icons of eight places are known by their `type`, and others take an `icon` and a `label`. The button for languages says the one in `language`. | **언어와 다른 사이트**<br>언어를 고르는 버튼은 `languages`, SNS 링크는 `social`, 다른 사이트 목록은 `familySites`에 넣으세요. 약관 뒤, 맨 끝에 놓입니다. `social`에서 아이콘이 준비된 여덟 곳은 `type`만 넣으면 되고, 다른 곳은 `icon`과 `label`을 넣으세요. 언어 버튼에는 `language`로 정한 언어가 보입니다. |
| 4_Menus | **Menus**<br>With `menus` the pages of the site are in columns beside the company, which fold under it where the footer is narrow. They are there in place of `contact` and `awards`. | **사이트 메뉴**<br>회사 정보 옆에 사이트의 페이지를 여러 단으로 보여 줄 때 `menus`를 쓰세요. 푸터가 좁으면 회사 정보 아래로 내려가 접힙니다. `contact`와 `awards` 대신 쓰는 모양입니다. |
| 5_Links | **Links and awards**<br>`links` are in a row over everything, with `linksDivider` between them. Where they do not fit, they fold under `labels.links`. `awards` go from the oldest to the newest, and the last six show under `labels.awards`. | **링크와 수상 내역**<br>맨 위에 링크를 한 줄로 놓을 때 `links`를 쓰세요. 링크 사이의 기호는 `linksDivider`로 정합니다. 한 줄에 들어가지 않으면 `labels.links` 아래로 접힙니다. 수상 내역은 `awards`에 오래된 것부터 넣으세요. 마지막 여섯 개가 `labels.awards` 아래에 보입니다. |
| 6_Colors | **Colors**<br>The footer is as dark in the light theme as in the dark one. Use the `colors` prop for others: its background, text (`title`, `text`, `caption`), links, lines and the button of the other sites. Here they go by the main color of the theme. | **색상**<br>푸터는 라이트 테마에서도 다크 테마처럼 어둡습니다. 배경, 글자(`title`, `text`, `caption`), 링크, 선, 다른 사이트 버튼의 색은 `colors`로 바꾸세요. 이 예제는 테마의 Primary 색을 따릅니다. |

## header

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Set `current` to the `href` of the page the user is on. Items with `items` of their own open under a mouse, a press or keys, and the header stays as the page scrolls. The box around it stands for a screen here, with less room at the sides (`classNames.bar`), and `onNavigate` keeps the links from leaving this page. | **기본**<br>사용자가 보고 있는 페이지의 `href`를 `current`에 넣으세요. 하위 `items`가 있는 항목은 마우스를 올리거나, 누르거나, 키보드로 열 수 있습니다. 페이지를 스크롤해도 헤더는 그대로 남습니다. 이 예제는 바깥 상자가 화면을 대신해서 양옆 여백을 줄였습니다(`classNames.bar`). `onNavigate`는 예제의 링크를 눌러도 이 페이지를 벗어나지 않게 하려고 넣었습니다. |
| 2_Overlay | **Over the first screen**<br>With `overlay` the page starts under the header, which is white and has no background until the page scrolls or an item opens. For a logo that is a picture, `overlayLogo` takes a white one. | **첫 화면 위에 겹치기**<br>큰 사진이 있는 첫 화면 위에 헤더를 겹칠 때 `overlay`를 쓰세요. 스크롤하거나 항목을 열기 전까지 헤더는 배경이 없고 글자는 흰색입니다. 로고가 이미지라면 `overlayLogo`에 흰색 로고를 넣으세요. |
| 3_ManyItems | **Many items**<br>Items that do not fit beside the logo and what is at the end go to a panel, as on a screen narrower than 1280px. In the panel one item unfolds at a time. | **항목이 많을 때**<br>항목이 로고와 오른쪽 끝 버튼 사이에 다 들어가지 않으면, 버튼을 눌러 여는 창으로 들어갑니다. 1280px보다 좁은 화면에서도 같습니다. 창에서는 항목이 한 번에 하나씩 펼쳐집니다. |
| 4_End | **At the end**<br>Put more after the items with `end`, and leave the theme button out with `themeButton={false}`. | **끝에 더 넣기**<br>항목 뒤에 버튼 같은 내용을 더 넣을 때 `end`를 쓰세요. 테마 버튼을 빼려면 `themeButton={false}`를 넣으세요. |
| 5_Colors | **Colors**<br>Use the `colors` prop to change the current page (`primary`, `active`), the background behind the bar (`background`) and what opens from it (`panelBackground`), and the rest. `opacity` sets how much of the page the background covers, from 80 to 100. | **색상**<br>지금 페이지(`primary`, `active`), 헤더의 배경(`background`), 헤더에서 열리는 창의 배경(`panelBackground`) 등의 색은 `colors`로 바꾸세요. 헤더의 배경이 뒤 페이지를 얼마나 가릴지는 `opacity`에 80부터 100까지로 정합니다. |

## label

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Link the label to its field with `htmlFor` and the `id` of the field, so pressing the label focuses the field and screen readers name it. Leave 8px between the two. | **기본**<br>레이블을 누르면 입력칸에 포커스가 가고, 화면 낭독기도 입력칸을 이 이름으로 읽습니다. 입력칸의 `id`를 `htmlFor`에 넣어 연결하세요. 레이블과 입력칸 사이는 8px 띄우세요. |
| 2_Help | **Help**<br>Use `help` to explain the field in a `Tooltip`, opened from an info icon next to the label. Name the icon with `helpLabel`; it is not part of the name of the field. | **도움말**<br>입력칸을 더 설명해야 할 때 `help`를 쓰세요. 레이블 옆에 정보 아이콘이 생기고, 거기서 `Tooltip`이 열립니다. 아이콘의 이름은 `helpLabel`로 붙이세요. 이 이름은 입력칸의 이름에 들어가지 않습니다. |
| 3_Beside | **Beside the Field**<br>Put the label and its field in a row to place the label beside the field. | **입력칸 옆에 두기**<br>레이블을 입력칸 옆에 두려면 둘을 한 줄에 넣으세요. |
| 4_Colors | **Colors**<br>Use the `colors` prop to change the label (`text`) and its info icon (`icon`). Here they go by the main color of the theme. | **색상**<br>레이블(`text`)과 정보 아이콘(`icon`)의 색은 `colors`로 바꾸세요. 이 예제는 테마의 Primary 색을 따릅니다. |
| 5_Required | **Required**<br>Use `required` for a star after the label of a field that has to be filled in. The field needs `required` of its own, which is what a form and a screen reader go by. | **필수**<br>꼭 채워야 하는 입력칸이면 `required`로 레이블 뒤에 별표를 붙이세요. 폼과 화면 낭독기는 입력칸의 `required`를 보므로, 입력칸에도 따로 넣으세요. |

## menu

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Set `current` to the `href` of the page the user is on. Items with `items` of their own unfold, and the one with the current page starts unfolded. `onNavigate` is only here to keep the links from leaving this page. | **기본**<br>사용자가 보고 있는 페이지의 `href`를 `current`에 넣으세요. 하위 `items`가 있는 항목은 누르면 펼쳐지고, 지금 페이지가 든 항목은 처음부터 펼쳐져 있습니다. `onNavigate`는 예제의 링크를 눌러도 이 페이지를 벗어나지 않게 하려고 넣었습니다. |
| 2_WithoutIcons | **Without icons**<br>Leave out `icon` and `title` for a plain list. `defaultOpen` starts an item unfolded, a long name goes on in the next line, and a `badge` from 100 is `99+`. | **아이콘 없이**<br>글자만 있는 목록으로 쓰려면 `icon`과 `title`을 빼세요. 처음부터 펼쳐 둘 항목에는 `defaultOpen`을 쓰세요. 긴 이름은 다음 줄로 이어지고, `badge`는 100부터 `99+`로 보입니다. |
| 3_Colors | **Colors**<br>Use the `colors` prop to change the current page (`primary`, `primaryBackground`), what is under the mouse and pressed (`hover`, `pressed`), badges (`badge`) and the rest. | **색상**<br>지금 페이지(`primary`, `primaryBackground`), 마우스를 올렸을 때(`hover`), 누를 때(`pressed`), 배지(`badge`) 등의 색은 `colors`로 바꾸세요. |

## pagination

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Shows five page numbers with the current one in the middle, or fewer where there is no room for them. An arrow with nowhere to go is disabled. | **기본**<br>지금 페이지를 가운데 두고 번호를 다섯 개 보여 줍니다. 자리가 좁으면 번호가 줄어듭니다. 더 갈 곳이 없는 화살표는 누를 수 없습니다. |
| 2_ManyPages | **Many Pages**<br>With more than 20 pages, buttons at both ends lead to the first and the last page. | **페이지가 많을 때**<br>페이지가 20개를 넘으면 양 끝에 처음과 마지막 페이지로 가는 버튼이 나옵니다. |
| 3_Variant | **Variant**<br>Use the `variant` prop to choose between `square`, `circle` and `clear`. | **모양**<br>버튼의 모양은 `variant`로 고르세요. `square`, `circle`, `clear`가 있습니다. |
| 4_Input | **Input**<br>Use `type="input"` to type the page instead. It moves on Enter or when the field loses focus, to the first or the last page when there is no such page. | **직접 입력**<br>페이지 번호를 직접 입력하게 하려면 `type="input"`을 쓰세요. `Enter`를 누르거나 입력칸을 벗어나면 이동합니다. 없는 페이지를 입력하면 처음이나 마지막 페이지로 갑니다. |
| 5_Colors | **Colors**<br>Use the `colors` prop to change the current page (`primary`), what is under the mouse (`primaryBackground`) and the rest. Longer numbers make their buttons wider. | **색상**<br>지금 페이지(`primary`), 마우스를 올렸을 때(`primaryBackground`) 등의 색은 `colors`로 바꾸세요. 번호가 길면 버튼도 그만큼 넓어집니다. |
| 6_ItemsPerPage | **Items per Page**<br>Use `PaginationBar` with `totalItems` to tell the items on the page and let the user pick how many it has. A pick keeps the first item of the page in view. It takes one row from 720px of room, and two below. | **페이지당 항목 수**<br>한 페이지에 볼 항목 수를 사용자가 고르게 할 때 `PaginationBar`를 쓰세요. `totalItems`를 넣으면 지금 보이는 항목의 범위도 알려 줍니다. 항목 수를 바꿔도 보고 있던 첫 항목은 화면에 남습니다. 놓인 자리가 720px 이상이면 한 줄, 그보다 좁으면 두 줄입니다. |
| 7_Words | **Words**<br>Use `formatRange`, `pageSizeLabel` and `formatPageSize` for words of your own, and `pageSizes` for the numbers to pick from. | **문구**<br>문구를 바꾸려면 `formatRange`, `pageSizeLabel`, `formatPageSize`를 쓰세요. 고를 수 있는 항목 수는 `pageSizes`로 정합니다. |
| 8_Ends | **First and Last Numbers**<br>Use `ends="numbers"` to always show the first and the last page. `…` stands for the numbers that are left out. Where the row is narrow, only those around the current page are left. | **처음과 마지막 번호**<br>처음과 마지막 페이지 번호를 항상 보여 주려면 `ends="numbers"`를 쓰세요. 생략한 번호는 `…`로 보입니다. 자리가 좁으면 지금 페이지 주변의 번호만 남습니다. |

## period-picker

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Type both days, which the calendar shows as they are typed, or pick them there, where they count once they are confirmed. Without a mouse, a sheet asks for the start and then for the end. The value has a `start` and an `end` such as `2024-11-12`. | **기본**<br>시작일과 종료일을 입력하거나 달력에서 고릅니다. 입력한 날짜는 달력에도 보이고 바로 적용됩니다. 달력에서 고른 날짜는 확인을 눌러야 적용됩니다. 마우스를 쓰지 않는 기기에서는 시트가 열려 시작일과 종료일을 차례로 고릅니다. 값은 `start`와 `end`이고, 각각 `2024-11-12` 같은 문자열입니다. |
| 2_Limits | **Limits**<br>Use `min` and `max` for the first and the last day there is, `maxDays` for how long a period can be, and `isDateDisabled` for days it can neither start nor end on. | **고를 수 있는 범위**<br>고를 수 있는 첫 날짜와 마지막 날짜는 `min`과 `max`로, 기간의 최대 일수는 `maxDays`로 정하세요. 시작일이나 종료일로 고를 수 없는 날짜는 `isDateDisabled`로 정합니다. |
| 3_Language | **Language**<br>Use `locale` for the names of days and months, `separator` for what is between the numbers of a date, `weekStart` for the first day of the week and `labels` for the other words. | **언어**<br>요일과 달 이름의 언어는 `locale`로 정하세요. 연, 월, 일 사이의 기호는 `separator`, 한 주가 시작하는 요일은 `weekStart`, 나머지 문구는 `labels`로 바꿉니다. |
| 4_Error | **Error**<br>Use `error` and `errorMessage` to tell what is wrong with it. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. |
| 5_Disabled | **Disabled**<br>Use `disabled` to keep the period as it is. | **비활성**<br>기간을 바꿀 수 없게 하려면 `disabled`를 쓰세요. |
| 6_Colors | **Colors**<br>Use the `colors` prop to change the first and the last day (`primary`), the days between them (`primary20`), those up to the one under the mouse (`primaryBackground`), the icon and the rest. | **색상**<br>시작일과 종료일(`primary`), 그 사이의 날짜(`primary20`), 마우스를 올렸을 때의 구간(`primaryBackground`), 아이콘 등의 색은 `colors`로 바꾸세요. |

## progress-bar

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>A bar filled to `value` out of `max` (100 by default). `label` tells what is being done and names the `progressbar`; use `aria-label` for one without it. | **기본**<br>일이 얼마나 진행됐는지 막대로 보여 줍니다. `max`(기본값 100) 중 `value`만큼 채워집니다. 무엇을 하는 중인지는 `label`에 적으세요. 막대 위에 보이고 `progressbar`의 이름도 됩니다. `label`이 없으면 `aria-label`을 넣으세요. |
| 2_Step | **Step**<br>Use `variant="step"` for a multi-step flow. `max` is the number of steps and `value` the steps done; each step gets its own segment. | **단계**<br>여러 단계로 이어지는 흐름에는 `variant="step"`을 쓰세요. 막대가 단계마다 나뉩니다. `max`는 전체 단계 수, `value`는 끝난 단계 수입니다. |
| 3_ShowValue | **Show Value**<br>Use `showValue` to print the progress above the bar: a percent for a bar, `done / total` for steps. It comes with a `label` unless it is `false`. Values outside `0` to `max` are clamped. | **진행 상황 표시**<br>막대 위에 진행 상황을 보여 줄 때 `showValue`를 쓰세요. 막대는 퍼센트로, 단계형은 `3 / 6`처럼 보입니다. `label`이 있으면 저절로 나오고, 빼려면 `false`를 넣으세요. `0`보다 작은 값은 `0`으로, `max`보다 큰 값은 `max`로 맞춥니다. |
| 4_Colors | **Colors**<br>Use the `colors` prop to change the filled part (`primary`, and `success` and `error` by its status), the empty part (`track`) and the text above it (`text`). | **색상**<br>채워진 부분(`primary`, 상태에 따라 `success`와 `error`), 빈 부분(`track`), 막대 위의 글자(`text`) 색은 `colors`로 바꾸세요. |
| 5_Status | **Status**<br>A bar turns green, with a check, once it is full. Use `status="error"` for one that failed, and `status="progress"` for one that is full and not done yet. | **상태**<br>막대가 다 차면 초록색으로 바뀌고 체크가 나옵니다. 실패했을 때는 `status="error"`를, 다 찼지만 아직 끝나지 않았을 때는 `status="progress"`를 쓰세요. |

## radio

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Use `RadioGroup` with an `options` array to create a group of radio buttons. Only one option can be selected at a time. | **기본**<br>여러 옵션 중 하나만 고르게 합니다. `RadioGroup`에 `options` 배열을 넣으세요. |
| 2_Variant | **Variant**<br>Use `variant="button"` for buttons that are joined, and as wide as each other. The one that is chosen has a line of its own. | **모양**<br>폭이 같은 버튼을 이어 붙인 모양으로 쓰려면 `variant="button"`을 쓰세요. 고른 버튼은 배경과 테두리 색이 달라집니다. |
| 3_Direction | **Direction**<br>Use `direction="column"` to stack radio buttons vertically. Without it, they are in a row from 768px and in a column below. | **방향**<br>768px부터는 가로로, 그보다 좁으면 세로로 놓입니다. 항상 세로로 놓으려면 `direction="column"`을 쓰세요. |
| 4_Disabled | **Disabled**<br>Use `disabled` prop to prevent user interaction with all radio options. All radios will have a muted appearance and cannot be selected. | **비활성**<br>모든 옵션을 고를 수 없게 하려면 `disabled`를 쓰세요. 라디오가 모두 흐리게 보입니다. |
| 5_OneDisabled | **One disabled**<br>Use `disabled` of an option to keep that one from being chosen. | **하나만 비활성**<br>옵션 하나만 고를 수 없게 하려면 그 옵션에 `disabled`를 넣으세요. |

## search

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>A search input with a magnifier icon. Name it with `aria-label` (or a `<label>`) since it usually has no visible label. A clear button appears once there is a query, and `Escape` clears it too. | **기본**<br>돋보기 아이콘이 있는 검색 입력칸입니다. 보통 눈에 보이는 레이블이 없으니 `aria-label`이나 `<label>`로 이름을 붙이세요. 검색어를 치면 지우기 버튼이 나오고, `Escape`로도 지울 수 있습니다. |
| 2_Filter | **Filter**<br>Use `onChange` to filter a list while the user types. Clearing the query with the clear button or `Escape` also fires `onChange`, so the list resets. | **목록 걸러 보기**<br>검색어를 치는 동안 목록을 걸러 내려면 `onChange`를 쓰세요. 지우기 버튼이나 `Escape`로 검색어를 지울 때도 호출되므로 목록이 처음으로 돌아갑니다. |
| 3_OnSearch | **On Search**<br>Use `onSearch` to run a search when the user presses `Enter`. It receives the current query, and is not called on the `Enter` that confirms an IME composition. | **검색 실행**<br>`Enter`를 눌렀을 때 검색하려면 `onSearch`를 쓰세요. 지금 검색어를 받습니다. 한글처럼 조합하는 글자를 확정하는 `Enter`에는 호출되지 않습니다. |
| 4_Disabled | **Disabled**<br>Use the `disabled` prop to prevent searching. The clear button is hidden and `Escape` keeps the query. | **비활성**<br>검색할 수 없게 하려면 `disabled`를 쓰세요. 지우기 버튼이 나오지 않고, `Escape`를 눌러도 검색어가 그대로 남습니다. |
| 5_Button | **Button**<br>Use `showButton` for a button that searches as `Enter` does. `labels.search` is its text. | **검색 버튼**<br>`Enter` 대신 눌러서 검색하는 버튼을 두려면 `showButton`을 쓰세요. 버튼의 글자는 `labels.search`로 정합니다. |

## segmented-control

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Give it `options` and an `aria-label`. What it changes should change at once. Arrow keys move between the options, and choose them. | **기본**<br>고르는 즉시 화면이 바뀌는 곳에 씁니다. `options`를 넣고, `aria-label`로 이름을 붙이세요. 화살표 키로 옵션을 옮기면 바로 선택됩니다. |
| 2_Disabled | **Disabled**<br>Use `disabled` for all of it, or for one of its options. | **비활성**<br>고를 수 없게 하려면 `disabled`를 쓰세요. 전체에도, 옵션 하나에도 넣을 수 있습니다. |
| 3_Colors | **Colors**<br>Use the `colors` prop to change what is behind the options and the one that is chosen. Here they go by `primary` of the theme. | **색상**<br>옵션 뒤의 바탕과 고른 옵션의 색은 `colors`로 바꾸세요. 이 예제는 테마의 Primary 색을 따릅니다. |
| 4_Fit | **Fit**<br>Use `fit` for labels of very different lengths, so that each option is as wide as its own. It gets no narrower than they are: put it in a box that scrolls where there may be less room. | **글자 폭에 맞추기**<br>옵션마다 글자 길이가 많이 다르면 `fit`을 쓰세요. 옵션이 각자 자기 글자 폭에 맞춰집니다. 글자보다 좁아지지는 않으니, 자리가 모자랄 수 있으면 스크롤되는 상자 안에 넣으세요. |

## select

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Compound component with trigger and dropdown. Use `SelectTrigger` to create the button, `SelectContainer` for the dropdown, and `SelectOption` for each option. | **기본**<br>여러 부분을 조합해 만듭니다. 목록을 여는 버튼은 `SelectTrigger`, 목록은 `SelectContainer`, 옵션 하나는 `SelectOption`입니다. |
| 2_Radio | **Radio Type**<br>Use `type="radio"` for single selection mode. The selected option is highlighted with a check icon, and the dropdown closes after selection. | **하나만 고르기**<br>옵션을 하나만 고르게 하려면 `type="radio"`를 쓰세요. 고른 옵션에 체크 아이콘이 붙고 목록이 닫힙니다. |
| 3_Checkbox | **Checkbox Type**<br>Use `type="checkbox"` for multiple selection mode. Users can select multiple options, and use `showConfirmButton` on the container to add a confirm button. | **여러 개 고르기**<br>옵션을 여러 개 고르게 하려면 `type="checkbox"`를 쓰세요. 확인 버튼을 두려면 `SelectContainer`에 `showConfirmButton`을 넣으세요. |
| 4_Options | **Options**<br>Use the `options` prop as a shorthand to define options without compound components. Each option can have `label`, `value`, `disabled`, and `onClick` properties. | **옵션 한 번에 넣기**<br>부분을 조합하지 않고 옵션을 한 번에 넣을 때 `options`를 쓰세요. 옵션마다 `label`, `value`, `disabled`, `onClick`을 정할 수 있습니다. |
| 5_SubMenu | **Sub Menu**<br>Put a `Select` in the list of another one, with an option as its trigger. It opens beside the option, or in place of the list around it where neither side has room, as on a phone. | **하위 메뉴**<br>옵션에서 목록을 하나 더 열려면 목록 안에 `Select`를 넣고, 옵션을 그 목록을 여는 버튼으로 쓰세요. 하위 메뉴는 옵션 옆에 열립니다. 휴대폰처럼 양옆에 자리가 없으면 원래 목록이 있던 자리에 열립니다. |
| 6_Icons | **Icons**<br>Use `icon` for an icon of 16px before the text of an option, and `danger` for an option that does what cannot be undone. | **아이콘**<br>옵션 글자 앞에 16px 아이콘을 넣을 때 `icon`을 쓰세요. 삭제처럼 되돌릴 수 없는 옵션에는 `danger`를 쓰세요. |

## slider

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Drag the handle, press the track, use the arrow keys or type the number. What is typed counts on Enter or when the field loses focus, and goes to the closest value there is. | **기본**<br>손잡이를 끌거나 막대를 눌러 값을 바꿉니다. 화살표 키를 쓰거나 숫자를 입력해도 됩니다. 입력한 숫자는 `Enter`를 누르거나 입력칸을 벗어나면 적용되고, 고를 수 있는 가장 가까운 값으로 맞춰집니다. |
| 2_Parts | **Parts**<br>Use `showInput` and `showRange` to leave the field or the ends out. | **보여 줄 부분**<br>입력칸을 빼려면 `showInput`을, 양 끝의 최솟값과 최댓값을 빼려면 `showRange`를 `false`로 두세요. |
| 3_Step | **Step**<br>Use `step` for the distance between two values. | **간격**<br>값이 몇씩 바뀔지는 `step`으로 정하세요. |
| 4_Disabled | **Disabled**<br>Use `disabled` to keep the value as it is. | **비활성**<br>값을 바꿀 수 없게 하려면 `disabled`를 쓰세요. |
| 5_Colors | **Colors**<br>Use the `colors` prop to change the track, the handle and what is around it. | **색상**<br>막대와 손잡이, 그 주변의 색은 `colors`로 바꾸세요. |

## snackbar

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Put one `SnackbarProvider` around the app and show snackbars with `show` of `useSnackbar`. They stack at the bottom of the screen, five at most, and go after 4 seconds. | **기본**<br>앱 전체를 `SnackbarProvider`로 한 번 감싸고, `useSnackbar`의 `show`로 스낵바를 띄우세요. 화면 아래에 다섯 개까지 쌓이고, 4초 뒤에 사라집니다. |
| 2_Action | **Action**<br>Use `action` for a button that answers the message. The snackbar stays for 8 seconds then, and as long as the pointer or focus is on it. | **버튼**<br>메시지를 보고 바로 누를 버튼이 필요할 때 `action`을 쓰세요. 이때는 8초 동안 떠 있고, 마우스를 올렸거나 포커스가 있는 동안에는 사라지지 않습니다. |
| 3_Duration | **Duration**<br>Use `duration` for the milliseconds a snackbar stays, or `null` to keep it until `close` is called with the id `show` gives. | **떠 있는 시간**<br>스낵바가 떠 있을 시간은 `duration`에 밀리초로 넣으세요. `null`을 넣으면 `show`가 돌려준 id로 `close`를 부를 때까지 남아 있습니다. |
| 4_Look | **Look**<br>`Snackbar` is the look alone, for a place of your own. A long message wraps, and the button stays beside it. | **모양만 쓰기**<br>원하는 자리에 직접 놓을 때 `Snackbar`를 쓰세요. 모양만 있는 컴포넌트입니다. 메시지가 길면 줄이 바뀌고, 버튼은 그 옆에 그대로 있습니다. |
| 5_Colors | **Colors**<br>Use the `colors` prop of `Snackbar`, or of `SnackbarProvider` for all it shows. Here they go by the main color of the theme. | **색상**<br>스낵바 하나의 색은 `Snackbar`의 `colors`로 바꾸세요. 띄우는 스낵바를 모두 바꾸려면 `SnackbarProvider`에 넣으세요. 이 예제는 테마의 Primary 색을 따릅니다. |

## stepper

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Compound component with editable input. Use `StepperContainer` to wrap the buttons and input, and compose with `StepperDecreaseButton`, `StepperInput`, and `StepperIncreaseButton`. | **기본**<br>버튼으로 숫자를 바꾸거나 직접 입력합니다. `StepperContainer` 안에 `StepperDecreaseButton`, `StepperInput`, `StepperIncreaseButton`을 넣으세요. |
| 2_Type | **Type**<br>Use `type="text"` to display the value as read-only text instead of an editable input. Users can only change the value using the increase/decrease buttons. | **버튼으로만 바꾸기**<br>숫자를 직접 입력하지 못하게 하려면 `type="text"`를 쓰세요. 값이 글자로 보이고, 줄이기와 늘리기 버튼으로만 바꿀 수 있습니다. |
| 3_MinMax | **Min & Max**<br>Use `min` and `max` props to limit the value range. The decrease button is disabled at min value, and the increase button is disabled at max value. | **최솟값과 최댓값**<br>값의 범위는 `min`과 `max`로 정하세요. 최솟값에서는 줄이기 버튼을, 최댓값에서는 늘리기 버튼을 누를 수 없습니다. |
| 4_Disabled | **Disabled**<br>Use `disabled` on the `Stepper` where nothing of it can be used. | **비활성**<br>전체를 쓸 수 없게 하려면 `Stepper`에 `disabled`를 넣으세요. |

## tab

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Give a `TabTrigger` and its `TabPanel` the same `value`. Arrow keys, Home and End move between the tabs, and `defaultValue` is the tab selected at first. | **기본**<br>`TabTrigger`와 그 내용인 `TabPanel`에 같은 `value`를 넣으세요. 화살표 키와 `Home`, `End`로 탭을 옮길 수 있습니다. 처음에 선택할 탭은 `defaultValue`로 정합니다. |
| 2_Disabled | **Disabled**<br>A `disabled` tab cannot be selected, and the arrow keys skip it. | **비활성**<br>탭을 선택할 수 없게 하려면 `disabled`를 쓰세요. 화살표 키로 옮길 때도 건너뜁니다. |
| 3_Scroll | **Scroll**<br>Tabs that do not fit stay in one row, which scrolls. The selected tab and the focused one move into view. | **스크롤**<br>탭이 많으면 줄을 바꾸지 않고 옆으로 스크롤됩니다. 선택하거나 포커스한 탭은 보이는 자리로 옮겨 옵니다. |
| 4_Colors | **Colors**<br>Use the `colors` prop of `TabList` to change the selected tab (`primary`), the other tabs (`text`), the disabled ones (`disabledText`) and the focus ring (`focus`). | **색상**<br>선택된 탭(`primary`), 나머지 탭(`text`), 비활성 탭(`disabledText`), 포커스 테두리(`focus`)의 색은 `TabList`의 `colors`로 바꾸세요. |

## table

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Give it `columns`, `rows` and a `rowKey`. With `rowHref` the first column is a link, which is pressed anywhere in the row. A column with `compare` sorts the rows, and `actions` are at the end of each. `onNavigate` is only here to keep the rows from leaving this page. | **기본**<br>`columns`, `rows`, `rowKey`를 넣으세요. 줄을 눌러 상세 화면으로 가게 하려면 `rowHref`를 쓰세요. 첫 칸이 링크가 되고, 줄 어디를 눌러도 이동합니다. 정렬할 칸에는 `compare`를, 줄 끝에 둘 버튼은 `actions`에 넣으세요. `onNavigate`는 예제의 줄을 눌러도 이 페이지를 벗어나지 않게 하려고 넣었습니다. |
| 2_Selection | **Selection**<br>Rows have a checkbox with `selectable`, `selected` or `defaultSelected`, and `onSelect` gets the keys of those that are checked. `isRowSelectable` keeps some out of it. | **줄 고르기**<br>줄마다 체크박스를 두려면 `selectable`을 쓰세요. `selected`나 `defaultSelected`를 넣어도 생깁니다. 고른 줄의 키는 `onSelect`로 받고, 고를 수 있는 줄은 `isRowSelectable`로 정합니다. |
| 3_Totals | **Totals**<br>`footer` has what is under each column. `size="sm"` makes the rows 40px tall in place of 48px. | **합계**<br>칸마다 맨 아래에 합계를 보여 줄 때 `footer`를 쓰세요. 줄 높이를 48px에서 40px로 줄이려면 `size="sm"`을 쓰세요. |
| 4_Filter | **Filter**<br>A column with `filter` has a list in its header, which counts once `Done` is pressed. Give it the rows that are left. Cards have no headers, so keep a `Search` or a `Dropdown` over a table that is read on a phone. | **필터**<br>머리 칸에서 조건을 골라 맞는 줄만 보여 주려면 칸에 `filter`를 넣으세요. `Done`을 누르면 적용됩니다. 조건에 맞는 줄만 골라 `rows`에 넣는 일은 직접 해야 합니다. 카드 모양에는 머리 칸이 없으니, 휴대폰에서도 보는 표라면 위에 `Search`나 `Dropdown`을 함께 두세요. |
| 5_Height | **Height**<br>With a `height` the rows scroll under the header, which stays where it is. | **높이**<br>줄이 많아 표 안에서 스크롤하게 하려면 `height`를 정하세요. 머리 줄은 그대로 있고 그 아래의 줄만 스크롤됩니다. |
| 6_LongText | **Long text**<br>Text that is too long for its column is cut off, and a tooltip shows all of it. `note` is a smaller line under it. | **긴 글**<br>칸보다 긴 글은 잘리고, 전체 내용은 툴팁으로 볼 수 있습니다. 그 아래에 작은 글을 더 넣으려면 `note`를 쓰세요. |
| 7_States | **States**<br>`loading` shows gray bars where there are no rows yet, and dims those that are there. `empty` is what it says without rows, and `error` where they could not be loaded. | **상태**<br>불러오는 동안 `loading`을 쓰세요. 줄이 아직 없으면 회색 막대가 보이고, 있으면 그 줄이 흐려집니다. 줄이 없을 때의 안내는 `empty`, 불러오지 못했을 때의 안내는 `error`에 넣으세요. |
| 8_Narrow | **Narrow**<br>In less than 640px of room each row is a card. `narrow="scroll"` keeps the table for rows that are compared, and its first column stays as the others scroll. | **좁은 자리**<br>놓인 자리가 640px보다 좁으면 줄마다 카드로 바뀝니다. 줄끼리 비교하는 표라면 `narrow="scroll"`로 표 모양을 유지하세요. 첫 칸은 그대로 있고 나머지 칸이 옆으로 스크롤됩니다. |
| 9_Colors | **Colors**<br>Pass `colors` to customize the table. | **색상**<br>표의 색은 `colors`로 바꾸세요. |

## textarea

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Basic textarea for multi-line user input. | **기본**<br>여러 줄을 입력하는 입력칸입니다. |
| 2_Error | **Error**<br>Use `error` and `errorMessage` to show validation feedback. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. |
| 3_Disabled | **Disabled**<br>Disabled textareas keep the value visible while preventing edits. | **비활성**<br>내용은 보여 주되 고칠 수 없게 하려면 `disabled`를 쓰세요. |
| 4_Colors | **Colors**<br>Override the component color variables to match a custom theme. | **색상**<br>입력칸의 색을 테마에 맞추려면 `colors`로 바꾸세요. |
| 5_Rows | **Rows**<br>It grows with its text. Use `rows` for how tall it is at least, and `maxRows` for how tall it gets before it scrolls. | **줄 수**<br>글이 길어지면 입력칸도 함께 늘어납니다. 최소 줄 수는 `rows`로, 스크롤되기 전까지 늘어날 줄 수는 `maxRows`로 정하세요. |
| 6_Count | **Count**<br>Use `showCount` to tell how long the text is, of `maxLength` if there is one. | **글자 수**<br>글자 수를 보여 줄 때 `showCount`를 쓰세요. `maxLength`가 있으면 최대 글자 수도 함께 나옵니다. |

## textbox

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Basic text input with placeholder. Includes a clear button that appears when the input has value. | **기본**<br>한 줄을 입력하는 입력칸입니다. 비어 있을 때 보일 안내 글은 `placeholder`에 넣으세요. 글자를 입력하면 지우기 버튼이 나옵니다. |
| 2_Error | **Error**<br>Use `error` prop to display the input in an error state with a red border. Use `errorMessage` prop to show a validation message below the input. | **오류**<br>잘못 입력했을 때 `error`를 쓰면 테두리가 빨간색으로 바뀝니다. 입력칸 아래에 오류 메시지도 보여 주려면 `errorMessage`를 쓰세요. |
| 3_Disabled | **Disabled**<br>Use `disabled` prop to prevent user interaction. The input will have a muted appearance and the clear button will be hidden. | **비활성**<br>입력할 수 없게 하려면 `disabled`를 쓰세요. 입력칸이 흐리게 보이고 지우기 버튼도 나오지 않습니다. |
| 4_Icon | **Icon**<br>Pass a React node to the `icon` prop to display an icon on the left side of the input. Useful for search fields or inputs with visual context. | **아이콘**<br>검색칸처럼 무엇을 입력하는 곳인지 그림으로 알려 줄 때 `icon`을 쓰세요. 입력칸 왼쪽에 보이며, React 노드를 넣습니다. |
| 5_Width | **Width**<br>It is 200 pixels wide, and no wider than what it is in. Use `width` for another number of pixels or a CSS width such as `100%`. | **너비**<br>기본 너비는 200px이고, 놓인 자리보다 넓어지지 않습니다. 다른 너비로 쓰려면 `width`에 픽셀 수나 `100%` 같은 CSS 너비를 넣으세요. |

## theme-button

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Shows the theme the page is in and switches to the other one. Put `ThemeScript` in the head, so the page starts in the theme that was chosen before. | **기본**<br>지금 테마를 보여 주고, 누르면 다른 테마로 바꿉니다. 다음에 열 때도 고른 테마로 시작하려면 `ThemeScript`를 `<head>`에 넣으세요. |
| 2_Size | **Size**<br>Use `size` for a button of 32px, 40px or 48px. Its icon is 16px, 20px or 24px large. | **크기**<br>버튼의 크기는 `size`로 고르세요. 32px, 40px, 48px이고 아이콘은 각각 16px, 20px, 24px입니다. |
| 3_Labels | **Labels**<br>Screen readers say what a press does. Use `labels` to say it in the language of the page. | **화면 낭독기 문구**<br>화면 낭독기는 버튼을 누르면 일어날 일을 읽어 줍니다. 페이지의 언어에 맞게 `labels`로 바꾸세요. |
| 4_Colors | **Colors**<br>Use the `colors` prop to change the icon (`text`) and the focus ring (`primaryFocus`). Here the icon goes by the main color of the theme. | **색상**<br>아이콘(`text`)과 포커스 테두리(`primaryFocus`)의 색은 `colors`로 바꾸세요. 이 예제의 아이콘은 테마의 Primary 색을 따릅니다. |
| 5_Variant | **Variant**<br>Use `variant="filled"` beside icons that are filled, such as those of GitHub and Discord. It is `line` without it. | **모양**<br>GitHub나 Discord처럼 채워진 아이콘 옆에 둘 때 `variant="filled"`를 쓰세요. 정하지 않으면 선으로 그린 `line`입니다. |

## time-picker

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Type the time, where 15 is 3 in the afternoon, and arrow keys change the part they are in. Without a mouse, a sheet has wheels to turn. The value is a string such as `15:43`. | **기본**<br>시간을 입력합니다. 15를 치면 오후 3시가 되고, 화살표 키를 누르면 커서가 있는 부분이 바뀝니다. 마우스를 쓰지 않는 기기에서는 시트가 열리고, 숫자를 위아래로 돌려 고릅니다. 값은 `15:43` 같은 문자열입니다. |
| 2_Limits | **Limits**<br>Use `min` and `max` for the first and the last time there is, and `minuteStep` for the minutes between them. A time that is typed and cannot be picked is told, and not taken. | **고를 수 있는 범위**<br>고를 수 있는 첫 시간과 마지막 시간은 `min`과 `max`로, 분 간격은 `minuteStep`으로 정하세요. 고를 수 없는 시간을 입력하면 오류로 알려 주고 값은 바꾸지 않습니다. |
| 3_Seconds | **Seconds and the whole day**<br>Use `seconds` for a time to the second, and `hour12={false}` for hours from 0 to 23. | **초와 24시간**<br>초까지 입력받으려면 `seconds`를 쓰세요. 오전과 오후 없이 0시부터 23시까지 쓰려면 `hour12={false}`를 넣으세요. |
| 4_Language | **Language**<br>Use `locale` for the halves of the day and their place, `separator="unit"` for units in place of colons, and `labels` for the other words. | **언어**<br>오전과 오후를 나타내는 말과 그 자리는 `locale`을 따릅니다. `:` 대신 시, 분 같은 단위를 쓰려면 `separator="unit"`을 쓰세요. 나머지 문구는 `labels`로 바꿉니다. |
| 5_Error | **Error**<br>Use `error` and `errorMessage` to tell what is wrong with it. | **오류**<br>무엇이 잘못됐는지 알려 줄 때 `error`와 `errorMessage`를 쓰세요. |
| 6_Disabled | **Disabled**<br>Use `disabled` to keep the time as it is. | **비활성**<br>시간을 바꿀 수 없게 하려면 `disabled`를 쓰세요. |
| 7_Colors | **Colors**<br>Use the `colors` prop to change the line and what is picked (`primary`), the part that is typed (`primary20`), the icon and the rest. | **색상**<br>선과 고른 시간(`primary`), 입력 중인 부분(`primary20`), 아이콘 등의 색은 `colors`로 바꾸세요. |

## toggle

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Basic toggle switch. Click to toggle between on and off states. Use `value` or `defaultValue` to control the toggle state. | **기본**<br>누를 때마다 켜지고 꺼집니다. 처음 상태만 정하려면 `defaultValue`를, 상태를 직접 관리하려면 `value`를 쓰세요. |
| 2_Variant | **Variant**<br>Use `variant="switch"` for a thin bar under a larger knob. | **모양**<br>얇은 막대 위에 큰 손잡이가 놓인 모양으로 쓰려면 `variant="switch"`를 쓰세요. |
| 3_Disabled | **Disabled**<br>Use `disabled` prop to prevent user interaction. The toggle is faded and cannot be toggled. | **비활성**<br>켜거나 끌 수 없게 하려면 `disabled`를 쓰세요. 토글이 흐리게 보입니다. |
| 4_Colors | **Colors**<br>Pass in an object containing color tokens into `colors` prop. Customize the toggle appearance using `primary`, `bg`, `hoverBg`, `primaryHoverBg`, `disabledBg`, and more. | **색상**<br>토글의 색은 `colors`로 바꾸세요. `primary`, `bg`, `hoverBg`, `primaryHoverBg`, `disabledBg` 등을 정할 수 있습니다. |
| 5_Labels | **Labels**<br>Use `labels` to write what it is off and on at its sides. A press on the other one switches to it. A screen reader hears the switch, not its labels, so give it an `aria-label`. | **양옆 글자**<br>꺼짐과 켜짐이 무엇인지 양옆에 적을 때 `labels`를 쓰세요. 반대쪽 글자를 누르면 그쪽으로 바뀝니다. 화면 낭독기는 이 글자가 아니라 스위치를 읽으니 `aria-label`도 넣으세요. |
| 6_Size | **Size**<br>Use `size` for one that goes with text of 12px, 14px or 16px. All of them take presses in 28px at least. | **크기**<br>12px, 14px, 16px 글자 옆에 둘 때 어울리는 크기를 `size`로 고르세요. 어느 크기든 누르는 자리는 28px 이상입니다. |

## tooltip

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Wrap one focusable element, such as a button or a link. The tooltip opens when the pointer rests on it or when it is focused or tapped, closes on `Escape` or a press outside, and describes the element through `aria-describedby`. | **기본**<br>버튼이나 링크처럼 포커스할 수 있는 요소 하나를 감싸세요. 마우스를 올려 두거나, 포커스하거나, 터치하면 툴팁이 열리고 `Escape`나 바깥을 누르면 닫힙니다. 툴팁의 글은 `aria-describedby`로 그 요소의 설명이 됩니다. |
| 2_Placement | **Placement**<br>Use `placement` to show the tooltip on the `top` (default), `bottom`, `left` or `right` of its trigger. Add `-start` or `-end` to line it up with an edge of the trigger instead of its center. | **위치**<br>툴팁이 나올 쪽은 `placement`로 정하세요. `top`(기본값), `bottom`, `left`, `right`가 있습니다. 가운데가 아니라 한쪽 끝에 맞추려면 `-start`나 `-end`를 붙이세요. |
| 3_IconButton | **Info Icon**<br>Put an info button next to a field label to explain the field. The button needs its own `aria-label`; the tooltip text becomes its description. | **정보 아이콘**<br>입력칸을 설명할 때 레이블 옆에 정보 버튼을 두세요. 버튼에는 `aria-label`로 이름을 붙이세요. 툴팁의 글은 버튼의 설명이 됩니다. |
| 4_Colors | **Colors**<br>Use the `colors` prop to change the bubble (`background`) and its text (`text`). Here they go by the main color of the theme. `openDelay` and `closeDelay` set how long the pointer rests before the tooltip opens and closes. | **색상**<br>말풍선(`background`)과 글자(`text`)의 색은 `colors`로 바꾸세요. 이 예제는 테마의 Primary 색을 따릅니다. 툴팁이 열리고 닫히기까지 기다리는 시간은 `openDelay`와 `closeDelay`로 정합니다. |

## uploader

| 파일 | 영어 | 한국어 |
| --- | --- | --- |
| 1_Default | **Default**<br>Drop files or pick them. The uploader keeps the list and tells what cannot be uploaded; sending the files is up to you. `onAdd` has the files to send, and `progress` of a file shows how far it is. | **기본**<br>파일을 끌어다 놓거나 눌러서 고릅니다. 파일 목록과 올릴 수 없는 파일의 안내는 컴포넌트가 보여 줍니다. 파일을 서버로 보내는 코드는 직접 작성하세요. 보낼 파일은 `onAdd`로 받고, 얼마나 보냈는지는 파일의 `progress`로 보여 주세요. |
| 2_Image | **Image**<br>Use `type="image"` to show a picture of each file, in a row that scrolls. `src` is the address of one that was uploaded before. | **이미지**<br>파일마다 그림을 보여 줄 때 `type="image"`를 쓰세요. 그림은 옆으로 스크롤되는 한 줄에 놓입니다. 이미 올라간 그림의 주소는 `src`에 넣으세요. |
| 3_Single | **One file**<br>Without `multiple` there is one file, in the place of where it was dropped. Another one that is picked or dropped takes its place. `name` sends it with a form, like a file input. | **파일 하나**<br>`multiple`이 없으면 파일을 하나만 받고, 파일을 놓던 자리에 그 파일이 보입니다. 다른 파일을 고르거나 놓으면 바뀝니다. 파일 input처럼 폼과 함께 보내려면 `name`을 넣으세요. |
| 4_States | **States**<br>`progress` goes from 0 to 1, or is `unknown` where there is no telling. Leave it out for a file that is done, and set `error` for one that could not be sent. `size` is for one that is on a server already, and so is `href`, which downloads it by its name. | **상태**<br>얼마나 올라갔는지는 `progress`에 0부터 1까지로 넣으세요. 알 수 없으면 `unknown`을 넣고, 다 올라갔으면 비워 두세요. 보내지 못한 파일에는 `error`를 넣으세요. 이미 서버에 있는 파일은 `size`로 크기를 알려 주고, 이름을 눌러 내려받게 하려면 `href`를 넣으세요. |
| 5_Disabled | **Disabled**<br>Use `disabled` to take no files, and to keep those there are. | **비활성**<br>파일을 올리거나 지울 수 없게 하려면 `disabled`를 쓰세요. 이미 있는 파일은 그대로 보입니다. |
| 6_Colors | **Colors**<br>Use the `colors` prop to change what files are over it and the arc of one on its way (`primary`), the box (`background`), the line around it (`border`) and the rest. | **색상**<br>파일을 끌어왔을 때와 올리는 중의 표시(`primary`), 상자(`background`), 테두리(`border`) 등의 색은 `colors`로 바꾸세요. |
| 7_Size | **Size**<br>Use `size="sm"` for one that is 72px tall. It is so by itself where there is no mouse, or less than 480px of room. | **크기**<br>높이가 72px인 낮은 모양으로 쓰려면 `size="sm"`을 쓰세요. 마우스가 없는 기기나 폭이 480px보다 좁은 자리에서는 저절로 이 모양이 됩니다. |
