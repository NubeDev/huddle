export const BUS_NAME = 'dev.danielbrai.Huddle';

export const OBJECT_PATH = '/dev/danielbrai/Huddle';

// Lists are JSON so a new field never breaks a program that already talks to Huddle
export const INTERFACE_XML = `<node>
  <interface name="dev.danielbrai.Huddle1">
    <method name="ListWindows"><arg type="s" direction="out" name="windows"/></method>
    <method name="ListGroups"><arg type="s" direction="out" name="groups"/></method>
    <method name="CreateGroup">
      <arg type="s" direction="in" name="kind"/>
      <arg type="au" direction="in" name="windows"/>
      <arg type="s" direction="in" name="name"/>
      <arg type="b" direction="in" name="fill"/>
      <arg type="u" direction="out" name="group"/>
    </method>
    <method name="AddWindow">
      <arg type="u" direction="in" name="group"/>
      <arg type="u" direction="in" name="window"/>
    </method>
    <method name="RemoveWindow"><arg type="u" direction="in" name="window"/></method>
    <method name="RenameGroup">
      <arg type="u" direction="in" name="group"/>
      <arg type="s" direction="in" name="name"/>
    </method>
    <method name="SetKind">
      <arg type="u" direction="in" name="group"/>
      <arg type="s" direction="in" name="kind"/>
    </method>
    <method name="ArrangeSplit">
      <arg type="u" direction="in" name="group"/>
      <arg type="b" direction="in" name="vertical"/>
      <arg type="ad" direction="in" name="shares"/>
    </method>
    <method name="FocusWindow"><arg type="u" direction="in" name="window"/></method>
    <method name="Ungroup"><arg type="u" direction="in" name="group"/></method>
  </interface>
</node>`;

export const MIN_SHARE = 0.1;

export const MAX_NAME_LENGTH = 80;
