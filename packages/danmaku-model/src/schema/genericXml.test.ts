import { describe, expect, it } from 'vitest'

import { xmlToJSON } from '../utils'
import { zXmlParsedJson } from './genericXml.js'

const countHeaderData = {
  i: {
    chatserver: { _text: 'chat.example.com' },
    chatid: { _text: '1000' },
    count: { _text: '1' },
    d: [
      {
        _attributes: {
          p: '1,1,25,16777215,0,0,1336434046,1593741798891001825',
        },
        _text: 'first comment',
      },
    ],
  },
}

const fullHeaderXml = `
<?xml version="1.0" encoding="UTF-8"?>
<i>
    <chatserver>chat.example.com</chatserver>
    <chatid>2000</chatid>
    <mission>0</mission>
    <maxlimit>1500</maxlimit>
    <state>0</state>
    <real_name>0</real_name>
    <source>k-v</source>
    <d p="661.75900,1,25,16777215,1722612346,0,dcea39e9,1640150253296739072,10">hello</d>
    <d p="368.13200,1,25,16777215,1722065258,0,6a666376,1635560942807178752,10">你好</d>
</i>
`

const fullHeaderData = {
  _declaration: { _attributes: { version: '1.0', encoding: 'UTF-8' } },
  i: {
    chatserver: { _text: 'chat.example.com' },
    chatid: { _text: '2000' },
    mission: { _text: '0' },
    maxlimit: { _text: '1500' },
    state: { _text: '0' },
    real_name: { _text: '0' },
    source: { _text: 'k-v' },
    d: [
      {
        _attributes: {
          p: '661.759,1,25,16777215,1722612346,0,dcea39e9,1640150253296739072,10',
        },
        _text: 'hello',
      },
    ],
  },
}

describe('zXmlParsedJson', () => {
  it('parses a header with a count field', () => {
    const result = zXmlParsedJson.parse(countHeaderData)
    expect(result).toEqual([
      {
        p: '1,1,16777215',
        m: 'first comment',
      },
    ])
  })

  it('parses already converted json', () => {
    const result = zXmlParsedJson.parse(fullHeaderData)
    expect(result).toEqual([
      {
        p: '661.759,1,16777215',
        m: 'hello',
      },
    ])
  })

  it('parses xml text', async () => {
    const data = await xmlToJSON(fullHeaderXml)
    const result = zXmlParsedJson.parse(data)
    expect(result).toEqual([
      {
        p: '661.759,1,16777215',
        m: 'hello',
      },
      {
        p: '368.132,1,16777215',
        m: '你好',
      },
    ])
  })
})
