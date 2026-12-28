import { createContext, useContext } from 'react';
import type { BaseChoice, Named } from './types';

const text = {
  order: ['New order', '点餐'],
  orders: ['Orders', '订单'],
  kitchen: ['Kitchen', '厨房'],
  menu: ['Menu', '菜单'],
  enterPin: ['Enter staff PIN', '输入员工密码'],
  signIn: ['Sign in', '登录'],
  loading: ['Loading…', '加载中…'],
  retry: ['Try again', '重试'],
  search: ['Search dishes', '搜索菜品'],
  buildDish: ['Build a dish', '搭配新菜'],
  buildHint: ['Pick rice or noodles, then vegetables and protein', '先选饭或面，再选蔬菜和肉类'],
  bases: ['Rice & noodles', '饭 / 面'],
  vegetables: ['Vegetables', '蔬菜'],
  proteins: ['Protein & other', '肉类及其他'],
  size: ['Size', '份量'],
  rice: ['Rice', '炒饭'],
  noodles: ['Noodles', '炒面'],
  servedWith: ['Rice or noodles?', '炒饭还是炒面？'],
  addVegetables: ['Add vegetables?', '加蔬菜吗？'],
  noVegetables: ['No vegetables', '不要菜'],
  included: ['included', '已含'],
  vegetablePrice: ['First time adding this: enter what it costs. It will be saved.', '第一次添加：请输入加价，下次自动使用。'],
  addToOrder: ['Add to order', '加入订单'],
  vegetableAddOns: ['Vegetables for rice/noodles', '饭/面加蔬菜'],
  starters: ['Starters', '小吃汤'],
  rice_noodles: ['Rice & noodles', '饭面'],
  meat_seafood: ['Meat & seafood', '肉海鲜'],
  specials: ['Specials', '特餐'],
  drinks: ['Drinks & more', '饮料等'],
  regular: ['Regular', '标准'],
  setPrice: ['Set price', '定价'],
  firstPrice: ['New dish: enter its price. It will be saved for next time.', '新搭配：请输入价格，下次自动使用。'],
  saveAndAdd: ['Save price & add', '保存价格并加入'],
  newIngredient: ['+ New', '+ 新增'],
  ingredientName: ['English name', '英文名'],
  chineseName: ['Chinese name', '中文名'],
  soldOut: ['Sold out', '售完'],
  available: ['Available', '有货'],
  takeout: ['Takeout', '外卖'],
  dineIn: ['Dine in', '堂食'],
  table: ['Table', '桌号'],
  customer: ['Customer name', '客人姓名'],
  phone: ['Phone', '电话'],
  sending: ['Sending…', '正在下单…'],
  stopAdding: ['Stop adding', '停止加单'],
  noResults: ['No dishes found', '没有找到菜品'],
  short: ['Short by', '还差'],
  emptyCart: ['Tap a dish to start', '点击菜品开始'],
  total: ['Total', '合计'],
  sendPay: ['Send & pay', '下单并付款'],
  clear: ['Clear order', '清空订单'],
  yes: ['Yes', '确定'],
  no: ['No, go back', '不，返回'],
  cannotUndo: ['This cannot be undone.', '此操作无法撤销。'],
  viewCart: ['View order', '查看订单'],
  ticket: ['Order', '点单'],
  back: ['Back', '返回'],
  addingTo: ['Adding to order', '加单到'],
  sent: ['Sent! Order', '已下单'],
  changes: ['Changes', '修改'],
  notes: ['Notes for the kitchen', '厨房备注'],
  remove: ['Remove', '删除'],
  done: ['Done', '完成'],
  close: ['Close', '关闭'],
  cancel: ['Cancel', '取消'],
  save: ['Save', '保存'],
  noOrders: ['No orders yet today', '今天还没有订单'],
  open: ['Unpaid', '未付款'],
  paid: ['Paid', '已付款'],
  voided: ['Cancelled', '已取消'],
  ready: ['Ready', '已做好'],
  cooking: ['Cooking', '制作中'],
  today: ['Today', '今天'],
  cash: ['Cash', '现金'],
  card: ['Card', '刷卡'],
  pay: ['Take payment', '收款'],
  received: ['Cash received', '收到现金'],
  exact: ['Exact', '刚好'],
  change: ['Change', '找零'],
  addItems: ['Add items', '加菜'],
  cancelOrder: ['Cancel order', '取消订单'],
  allCaughtUp: ['No orders waiting', '没有待做订单'],
  allDone: ['All done', '全部完成'],
  dismiss: ['Dismiss', '知道了'],
  recent: ['Just finished', '刚完成'],
  bringBack: ['Bring back', '恢复'],
  minutes: ['min', '分钟'],
  addDish: ['Add dish', '新增菜品'],
  price: ['Price', '价格'],
  removeDish: ['Remove dish', '删除菜品'],
  addOns: ['Add-ons', '加料'],
  offline: ['Cannot reach the POS computer. Check the Wi-Fi.', '无法连接收银电脑，请检查 Wi-Fi。'],
  pin_required: ['Enter the staff PIN.', '请输入员工密码。'],
  wrong_pin: ['Wrong PIN.', '密码错误。'],
  too_many_attempts: ['Too many tries. Wait one minute.', '尝试次数过多，请等一分钟。'],
  item_unavailable: ['That dish is sold out or was removed.', '该菜品已售完或已删除。'],
  already_sent: ['An earlier version of this order was already sent. Check Orders before sending again.', '此订单之前已送出，请先查看订单再重发。'],
  already_exists: ['That name already exists.', '该名称已存在。'],
  price_required: ['This dish needs a price.', '此搭配需要定价。'],
  choice_required: ['Choose rice or noodles: remove that dish and add it again.', '请选炒饭或炒面：请删除该菜后重新添加。'],
  base_required: ['Pick rice, noodles or a vegetable first.', '请先选饭、面或蔬菜。'],
  order_closed: ['This order is already paid or cancelled.', '此订单已付款或已取消。'],
  total_changed: ['The order changed. Check the new total.', '订单有变动，请核对新的合计。'],
  not_enough_cash: ['Not enough cash.', '现金不足。'],
  not_found: ['That no longer exists.', '该项目已不存在。'],
  invalid_request: ['Please check what was entered.', '请检查输入内容。'],
  server_error: ['Something went wrong. Try again.', '出错了，请重试。'],
} satisfies Record<string, [string, string]>;

export type TextKey = keyof typeof text;
export type Language = 'en' | 'zh';

export const LanguageContext = createContext<Language>('en');

export function useText() {
  const language = useContext(LanguageContext);
  const index = language === 'en' ? 0 : 1;
  return {
    language,
    t: (key: TextKey) => text[key][index],
    /** Translates a code returned by the server. */
    problem: (code: string) => (code in text ? text[code as TextKey] : text.server_error)[index],
    name: (item: Named) => (language === 'en' ? item.nameEn : item.nameZh),
    /** A dish in the cart, including what it is served with. */
    lineName: (item: Named & { choice?: BaseChoice }) => {
      const dish = language === 'en' ? item.nameEn : item.nameZh;
      if (!item.choice) return dish;
      // Mirrors orderedName on the server, which names the saved order.
      const base = text[item.choice][index];
      const title = ['Rice/Noodles', '饭/面'][index];
      return dish.startsWith(title) ? dish.replace(title, base) : `${base} ${dish}`;
    },
    /** An add-on line. "No vegetables" is an instruction, not an addition. */
    extraName: (item: Named) =>
      `${item.nameEn === 'No vegetables' ? '' : '+ '}${language === 'en' ? item.nameEn : item.nameZh}`,
    otherName: (item: Named) => {
      const other = language === 'en' ? item.nameZh : item.nameEn;
      return item.nameEn === item.nameZh ? '' : other;
    },
    size: (label: string) =>
      language === 'en' ? label : ({ S: '小', M: '中', L: '大', Whole: '整只' }[label] ?? label),
  };
}
